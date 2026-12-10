import type { EmailProvider } from '../../integrations/email/email-provider.ts'
import type { WhatsAppProvider } from '../../integrations/messaging/whatsapp-provider.ts'
import type { NotificationDeliveryQueue } from './notification-delivery.queue.ts'
import type { NotificationRepository } from './notification.repository.ts'

export const NOTIFICATION_DELIVERY_MAX_ATTEMPTS = 5

interface Logger {
  warn(message: string, error?: unknown): void
}

export interface NotificationDeliveryService {
  process(deliveryId: string): Promise<void>
  sweep(now: Date): Promise<{ enqueued: number }>
}

export interface NotificationDeliveryServiceDeps {
  notifications: NotificationRepository
  emailProvider: EmailProvider
  whatsappProvider: WhatsAppProvider
  queue: NotificationDeliveryQueue
  logger?: Logger
  maxAttempts?: number
  retryAfterMs?: number
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Unknown delivery error'
  return message.slice(0, 1000)
}

export function createNotificationDeliveryService({
  notifications,
  emailProvider,
  whatsappProvider,
  queue,
  logger = console,
  maxAttempts = NOTIFICATION_DELIVERY_MAX_ATTEMPTS,
  retryAfterMs = 5 * 60 * 1000,
}: NotificationDeliveryServiceDeps): NotificationDeliveryService {
  return {
    async process(deliveryId) {
      const delivery = await notifications.findDeliveryById(deliveryId)

      if (!delivery || delivery.status === 'SENT' || delivery.status === 'SKIPPED') {
        return
      }

      if (delivery.attempts >= maxAttempts) {
        return
      }

      const notification = delivery.notification

      if (delivery.channel === 'EMAIL') {
        if (!emailProvider.isConfigured || notification.recipientEmail.trim().length === 0) {
          await notifications.updateDelivery(delivery.id, {
            status: 'SKIPPED',
            lastError: emailProvider.isConfigured
              ? 'Recipient has no email address'
              : 'Email provider is not configured',
          })
          return
        }

        try {
          const sent = await emailProvider.send({
            to: notification.recipientEmail,
            subject: notification.title,
            text: notification.message,
          })

          await notifications.updateDelivery(delivery.id, {
            status: 'SENT',
            attempts: delivery.attempts + 1,
            providerMessageId: sent.providerMessageId,
            sentAt: new Date(),
            lastError: null,
          })
        } catch (error) {
          await notifications.updateDelivery(delivery.id, {
            status: 'FAILED',
            attempts: delivery.attempts + 1,
            lastError: errorMessage(error),
          })
          throw error
        }

        return
      }

      if (
        !whatsappProvider.isConfigured ||
        !notification.recipientPhone ||
        notification.recipientPhone.trim().length === 0
      ) {
        await notifications.updateDelivery(delivery.id, {
          status: 'SKIPPED',
          lastError: whatsappProvider.isConfigured
            ? 'Recipient has no phone number'
            : 'WhatsApp provider is not configured',
        })
        return
      }

      try {
        const sent = await whatsappProvider.send({
          to: notification.recipientPhone,
          body: notification.message,
        })

        await notifications.updateDelivery(delivery.id, {
          status: 'SENT',
          attempts: delivery.attempts + 1,
          providerMessageId: sent.providerMessageId,
          sentAt: new Date(),
          lastError: null,
        })
      } catch (error) {
        await notifications.updateDelivery(delivery.id, {
          status: 'FAILED',
          attempts: delivery.attempts + 1,
          lastError: errorMessage(error),
        })
        throw error
      }
    },

    async sweep(now) {
      const due = await notifications.findDueDeliveries(
        new Date(now.getTime() - retryAfterMs),
        maxAttempts,
        100,
      )
      let enqueued = 0

      for (const delivery of due) {
        try {
          await queue.enqueueDelivery(delivery.id)
          enqueued += 1
        } catch (error) {
          logger.warn(`Failed to re-enqueue notification delivery ${delivery.id}`, error)
        }
      }

      return { enqueued }
    },
  }
}
