import type { Prisma, PrismaClient } from '../../generated/prisma/client.ts'
import type {
  CreateNotificationData,
  NotificationRepository,
  UpdateNotificationDeliveryData,
} from './notification.repository.ts'
import type {
  NotificationPreferenceInput,
  NotificationPreferenceRecord,
  NotificationRecord,
  NotificationDeliveryRecord,
  NotificationDeliveryWithNotification,
  NotificationListParams,
  NotificationListResult,
} from './notification.types.ts'

function toInputJson(data: Record<string, unknown> | null): Prisma.InputJsonValue | undefined {
  return data === null ? undefined : (data as Prisma.InputJsonValue)
}

export function createNotificationRepository(db: PrismaClient): NotificationRepository {
  return {
    create(data: CreateNotificationData): Promise<NotificationRecord> {
      return db.notification.create({
        data: {
          userId: data.userId,
          type: data.type,
          title: data.title,
          message: data.message,
          data: toInputJson(data.data),
          dedupeKey: data.dedupeKey,
          recipientName: data.recipientName,
          recipientEmail: data.recipientEmail,
          recipientPhone: data.recipientPhone,
        },
        include: { deliveries: true },
      })
    },

    findByDedupeKey(dedupeKey: string): Promise<NotificationRecord | null> {
      return db.notification.findUnique({
        where: { dedupeKey },
        include: { deliveries: true },
      })
    },

    async findManyForUser(params: NotificationListParams): Promise<NotificationListResult> {
      const where = {
        userId: params.userId,
        ...(params.unreadOnly ? { readAt: null } : {}),
      }

      const [items, total, unreadCount] = await db.$transaction([
        db.notification.findMany({
          where,
          include: { deliveries: true },
          orderBy: { createdAt: 'desc' },
          skip: params.skip,
          take: params.take,
        }),
        db.notification.count({ where }),
        db.notification.count({ where: { userId: params.userId, readAt: null } }),
      ])

      return { items, total, unreadCount }
    },

    async markRead(id: string, userId: string, readAt: Date): Promise<NotificationRecord | null> {
      const result = await db.notification.updateMany({
        where: { id, userId },
        data: { readAt },
      })

      if (result.count === 0) {
        return null
      }

      return db.notification.findUnique({
        where: { id },
        include: { deliveries: true },
      })
    },

    async markAllRead(userId: string, readAt: Date): Promise<number> {
      const result = await db.notification.updateMany({
        where: { userId, readAt: null },
        data: { readAt },
      })

      return result.count
    },

    findPreferences(userId: string): Promise<NotificationPreferenceRecord[]> {
      return db.notificationPreference.findMany({ where: { userId } })
    },

    async upsertPreferences(
      userId: string,
      inputs: NotificationPreferenceInput[],
    ): Promise<NotificationPreferenceRecord[]> {
      return db.$transaction(
        inputs.map((input) =>
          db.notificationPreference.upsert({
            where: { userId_type: { userId, type: input.type } },
            create: {
              userId,
              type: input.type,
              emailEnabled: input.emailEnabled ?? true,
              whatsappEnabled: input.whatsappEnabled ?? false,
            },
            update: {
              ...(input.emailEnabled === undefined
                ? {}
                : { emailEnabled: input.emailEnabled }),
              ...(input.whatsappEnabled === undefined
                ? {}
                : { whatsappEnabled: input.whatsappEnabled }),
            },
          }),
        ),
      )
    },

    async findDeliveryById(id: string): Promise<NotificationDeliveryWithNotification | null> {
      return db.notificationDelivery.findUnique({
        where: { id },
        include: { notification: true },
      })
    },

    createDelivery(notificationId, channel, status): Promise<NotificationDeliveryRecord> {
      return db.notificationDelivery.upsert({
        where: {
          notificationId_channel: { notificationId, channel },
        },
        create: { notificationId, channel, status },
        update: {},
      })
    },

    updateDelivery(
      id: string,
      data: UpdateNotificationDeliveryData,
    ): Promise<NotificationDeliveryRecord> {
      return db.notificationDelivery.update({ where: { id }, data })
    },

    findDueDeliveries(
      olderThan: Date,
      maxAttempts: number,
      limit: number,
    ): Promise<NotificationDeliveryWithNotification[]> {
      return db.notificationDelivery.findMany({
        where: {
          status: { in: ['PENDING', 'FAILED'] },
          attempts: { lt: maxAttempts },
          createdAt: { lte: olderThan },
        },
        include: { notification: true },
        orderBy: { createdAt: 'asc' },
        take: limit,
      })
    },
  }
}
