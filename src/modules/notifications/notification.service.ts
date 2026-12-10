import { NotFoundError } from '../../shared/errors/app-error.ts'
import { isUniqueConstraintError } from '../../shared/database/prisma-errors.ts'
import type { AuthenticatedUser } from '../../shared/types/hono.ts'
import type { EmailProvider } from '../../integrations/email/email-provider.ts'
import type { WhatsAppProvider } from '../../integrations/messaging/whatsapp-provider.ts'
import type { CustomerRepository } from '../customers/customer.repository.ts'
import type { UserRepository } from '../users/user.repository.ts'
import { buildNotificationContent, notificationAudience, notificationDedupeKey } from './notification.events.ts'
import { toNotificationDto } from './notification.mapper.ts'
import { noopNotificationDeliveryQueue } from './notification-delivery.queue.ts'
import type { NotificationDeliveryQueue } from './notification-delivery.queue.ts'
import type { NotificationRepository } from './notification.repository.ts'
import type { NotificationListQuery, UpdateNotificationPreferencesBody } from './notification.schemas.ts'
import type {
  NotificationDto,
  NotificationEvent,
  NotificationListDto,
  NotificationPreferenceDto,
  NotificationPreferenceInput,
  NotificationPreferenceRecord,
  NotificationPreferencesDto,
  NotificationPublisher,
  NotificationRecipient,
  NotificationRecord,
} from './notification.types.ts'
import { NOTIFICATION_TYPES } from './notification.types.ts'

interface Logger {
  warn(message: string, error?: unknown): void
}

export interface NotificationService extends NotificationPublisher {
  list(actor: AuthenticatedUser, query: NotificationListQuery): Promise<NotificationListDto>
  markRead(actor: AuthenticatedUser, id: string): Promise<NotificationDto>
  markAllRead(actor: AuthenticatedUser): Promise<{ updated: number }>
  getPreferences(actor: AuthenticatedUser): Promise<NotificationPreferencesDto>
  updatePreferences(
    actor: AuthenticatedUser,
    input: UpdateNotificationPreferencesBody,
  ): Promise<NotificationPreferencesDto>
}

export interface NotificationServiceDeps {
  notifications: NotificationRepository
  customers: CustomerRepository
  users: UserRepository
  emailProvider: EmailProvider
  whatsappProvider: WhatsAppProvider
  deliveryQueue?: NotificationDeliveryQueue
  logger?: Logger
  now?: () => Date
}

const DEFAULT_EMAIL_ENABLED = true
const DEFAULT_WHATSAPP_ENABLED = false

function defaultsFor(type: NotificationPreferenceRecord['type']): NotificationPreferenceDto {
  return {
    type,
    emailEnabled: DEFAULT_EMAIL_ENABLED,
    whatsappEnabled: DEFAULT_WHATSAPP_ENABLED,
  }
}

function mergePreferences(
  records: NotificationPreferenceRecord[],
): NotificationPreferenceDto[] {
  const byType = new Map(records.map((record) => [record.type, record]))

  return NOTIFICATION_TYPES.map((type) => {
    const record = byType.get(type)

    return {
      type,
      emailEnabled: record?.emailEnabled ?? DEFAULT_EMAIL_ENABLED,
      whatsappEnabled: record?.whatsappEnabled ?? DEFAULT_WHATSAPP_ENABLED,
    }
  })
}

function eventCustomerId(event: NotificationEvent): string | null {
  return 'customerId' in event ? event.customerId : null
}

function pagination(page: number, pageSize: number, total: number) {
  return {
    page,
    pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
  }
}

export function createNotificationService({
  notifications,
  customers,
  users,
  emailProvider,
  whatsappProvider,
  deliveryQueue = noopNotificationDeliveryQueue,
  logger = console,
  now = () => new Date(),
}: NotificationServiceDeps): NotificationService {
  async function recipientsFor(event: NotificationEvent): Promise<{
    recipients: NotificationRecipient[]
    customerName: string | null
  }> {
    const audience = notificationAudience(event)
    const customerId = eventCustomerId(event)
    const customer = customerId ? await customers.findById(customerId) : null

    if (audience.kind === 'staff') {
      const staff = await users.findActiveByRoles(['OWNER', 'MANAGER'])

      return {
        customerName: customer?.name ?? null,
        recipients: staff.map((user) => ({
          userId: user.id,
          name: user.name,
          email: user.email,
          phone: null,
        })),
      }
    }

    if (audience.kind === 'employee') {
      const employee = await users.findById(audience.employeeId)

      if (!employee || !employee.isActive) {
        return { recipients: [], customerName: customer?.name ?? null }
      }

      return {
        customerName: customer?.name ?? null,
        recipients: [
          {
            userId: employee.id,
            name: employee.name,
            email: employee.email,
            phone: null,
          },
        ],
      }
    }

    if (!customer) {
      return { recipients: [], customerName: null }
    }

    return {
      customerName: customer.name,
      recipients: [
        {
          userId: customer.userId,
          name: customer.name,
          email: customer.email,
          phone: customer.phone,
        },
      ],
    }
  }

  async function preferencesFor(
    userId: string | null,
    type: NotificationPreferenceRecord['type'],
  ): Promise<NotificationPreferenceDto> {
    if (!userId) {
      return defaultsFor(type)
    }

    const records = await notifications.findPreferences(userId)
    const record = records.find((item) => item.type === type)

    return {
      type,
      emailEnabled: record?.emailEnabled ?? DEFAULT_EMAIL_ENABLED,
      whatsappEnabled: record?.whatsappEnabled ?? DEFAULT_WHATSAPP_ENABLED,
    }
  }

  async function ensureDelivery(
    notification: NotificationRecord,
    channel: 'EMAIL' | 'WHATSAPP',
    preferenceEnabled: boolean,
    providerConfigured: boolean,
    available: boolean,
  ): Promise<void> {
    if (!preferenceEnabled || !available) {
      return
    }

    if (notification.deliveries.some((delivery) => delivery.channel === channel)) {
      return
    }

    const delivery = await notifications.createDelivery(
      notification.id,
      channel,
      providerConfigured ? 'PENDING' : 'SKIPPED',
    )

    if (delivery.status !== 'PENDING') {
      return
    }

    try {
      await deliveryQueue.enqueueDelivery(delivery.id)
    } catch (error) {
      logger.warn(
        `Failed to enqueue notification delivery ${delivery.id}; it will be retried by the sweep`,
        error,
      )
    }
  }

  async function createForRecipient(
    recipient: NotificationRecipient,
    content: ReturnType<typeof buildNotificationContent>,
    baseDedupeKey: string,
  ): Promise<void> {
    const dedupeKey = `${baseDedupeKey}:${recipient.userId ?? recipient.email.toLowerCase()}`
    let notification = await notifications.findByDedupeKey(dedupeKey)

    if (!notification) {
      try {
        notification = await notifications.create({
          userId: recipient.userId,
          type: content.type,
          title: content.title,
          message: content.message,
          data: content.data,
          dedupeKey,
          recipientName: recipient.name,
          recipientEmail: recipient.email,
          recipientPhone: recipient.phone,
        })
      } catch (error) {
        if (!isUniqueConstraintError(error)) {
          throw error
        }

        notification = await notifications.findByDedupeKey(dedupeKey)
      }
    }

    if (!notification) {
      throw new Error(`Notification ${dedupeKey} could not be persisted`)
    }

    const preference = await preferencesFor(recipient.userId, content.type)

    await ensureDelivery(
      notification,
      'EMAIL',
      preference.emailEnabled,
      emailProvider.isConfigured,
      recipient.email.trim().length > 0,
    )
    await ensureDelivery(
      notification,
      'WHATSAPP',
      preference.whatsappEnabled,
      whatsappProvider.isConfigured,
      recipient.phone !== null && recipient.phone.trim().length > 0,
    )
  }

  return {
    async publish(event) {
      const { recipients, customerName } = await recipientsFor(event)

      if (recipients.length === 0) {
        return
      }

      const content = buildNotificationContent(event, customerName)
      const baseDedupeKey = notificationDedupeKey(event)

      for (const recipient of recipients) {
        await createForRecipient(recipient, content, baseDedupeKey)
      }
    },

    async list(actor, query) {
      const { items, total, unreadCount } = await notifications.findManyForUser({
        userId: actor.id,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        unreadOnly: query.unreadOnly ?? false,
      })

      return {
        items: items.map(toNotificationDto),
        unreadCount,
        pagination: pagination(query.page, query.pageSize, total),
      }
    },

    async markRead(actor, id) {
      const notification = await notifications.markRead(id, actor.id, now())

      if (!notification) {
        throw new NotFoundError('Notification not found')
      }

      return toNotificationDto(notification)
    },

    async markAllRead(actor) {
      return { updated: await notifications.markAllRead(actor.id, now()) }
    },

    async getPreferences(actor) {
      return { preferences: mergePreferences(await notifications.findPreferences(actor.id)) }
    },

    async updatePreferences(actor, input) {
      const inputs: NotificationPreferenceInput[] = input.preferences.map((preference) => ({
        type: preference.type,
        ...(preference.emailEnabled === undefined
          ? {}
          : { emailEnabled: preference.emailEnabled }),
        ...(preference.whatsappEnabled === undefined
          ? {}
          : { whatsappEnabled: preference.whatsappEnabled }),
      }))

      await notifications.upsertPreferences(actor.id, inputs)

      return { preferences: mergePreferences(await notifications.findPreferences(actor.id)) }
    },
  }
}
