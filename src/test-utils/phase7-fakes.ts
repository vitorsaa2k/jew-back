import { randomUUID } from 'node:crypto'
import type {
  CreateNotificationData,
  NotificationRepository,
  UpdateNotificationDeliveryData,
} from '../modules/notifications/notification.repository.ts'
import type {
  NotificationDeliveryRecord,
  NotificationDeliveryWithNotification,
  NotificationListParams,
  NotificationListResult,
  NotificationPreferenceInput,
  NotificationPreferenceRecord,
  NotificationRecord,
  NotificationSummary,
} from '../modules/notifications/notification.types.ts'

function summary(record: NotificationRecord): NotificationSummary {
  const { deliveries: _deliveries, ...rest } = record
  return rest
}

export class InMemoryNotificationRepository implements NotificationRepository {
  readonly records: NotificationRecord[] = []
  readonly preferences: NotificationPreferenceRecord[] = []

  async create(data: CreateNotificationData): Promise<NotificationRecord> {
    if (this.records.some((record) => record.dedupeKey === data.dedupeKey)) {
      throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })
    }

    const now = new Date()
    const record: NotificationRecord = {
      id: randomUUID(),
      userId: data.userId,
      type: data.type,
      title: data.title,
      message: data.message,
      data: data.data,
      dedupeKey: data.dedupeKey,
      recipientName: data.recipientName,
      recipientEmail: data.recipientEmail,
      recipientPhone: data.recipientPhone,
      readAt: null,
      createdAt: now,
      updatedAt: now,
      deliveries: [],
    }

    this.records.push(record)
    return record
  }

  async findByDedupeKey(dedupeKey: string): Promise<NotificationRecord | null> {
    return this.records.find((record) => record.dedupeKey === dedupeKey) ?? null
  }

  async findManyForUser(params: NotificationListParams): Promise<NotificationListResult> {
    const all = this.records
      .filter((record) => record.userId === params.userId)
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
    const filtered = params.unreadOnly
      ? all.filter((record) => record.readAt === null)
      : all

    return {
      items: filtered.slice(params.skip, params.skip + params.take),
      total: filtered.length,
      unreadCount: all.filter((record) => record.readAt === null).length,
    }
  }

  async markRead(id: string, userId: string, readAt: Date): Promise<NotificationRecord | null> {
    const record = this.records.find((item) => item.id === id && item.userId === userId)

    if (!record) {
      return null
    }

    record.readAt = readAt
    record.updatedAt = new Date()
    return record
  }

  async markAllRead(userId: string, readAt: Date): Promise<number> {
    let updated = 0

    for (const record of this.records) {
      if (record.userId === userId && record.readAt === null) {
        record.readAt = readAt
        record.updatedAt = new Date()
        updated += 1
      }
    }

    return updated
  }

  async findPreferences(userId: string): Promise<NotificationPreferenceRecord[]> {
    return this.preferences.filter((preference) => preference.userId === userId)
  }

  async upsertPreferences(
    userId: string,
    inputs: NotificationPreferenceInput[],
  ): Promise<NotificationPreferenceRecord[]> {
    const result: NotificationPreferenceRecord[] = []

    for (const input of inputs) {
      let record = this.preferences.find(
        (preference) => preference.userId === userId && preference.type === input.type,
      )

      if (!record) {
        const now = new Date()
        record = {
          id: randomUUID(),
          userId,
          type: input.type,
          emailEnabled: input.emailEnabled ?? true,
          whatsappEnabled: input.whatsappEnabled ?? false,
          createdAt: now,
          updatedAt: now,
        }
        this.preferences.push(record)
      } else {
        if (input.emailEnabled !== undefined) {
          record.emailEnabled = input.emailEnabled
        }

        if (input.whatsappEnabled !== undefined) {
          record.whatsappEnabled = input.whatsappEnabled
        }

        record.updatedAt = new Date()
      }

      result.push(record)
    }

    return result
  }

  async findDeliveryById(id: string): Promise<NotificationDeliveryWithNotification | null> {
    for (const notification of this.records) {
      const delivery = notification.deliveries.find((item) => item.id === id)

      if (delivery) {
        return { ...delivery, notification: summary(notification) }
      }
    }

    return null
  }

  async createDelivery(
    notificationId: string,
    channel: NotificationDeliveryRecord['channel'],
    status: NotificationDeliveryRecord['status'],
  ): Promise<NotificationDeliveryRecord> {
    const notification = this.records.find((record) => record.id === notificationId)

    if (!notification) {
      throw new Error(`Notification ${notificationId} not found`)
    }

    const existing = notification.deliveries.find((delivery) => delivery.channel === channel)

    if (existing) {
      return existing
    }

    const now = new Date()
    const delivery: NotificationDeliveryRecord = {
      id: randomUUID(),
      notificationId,
      channel,
      status,
      attempts: 0,
      lastError: null,
      providerMessageId: null,
      sentAt: null,
      createdAt: now,
      updatedAt: now,
    }

    notification.deliveries.push(delivery)
    return delivery
  }

  async updateDelivery(
    id: string,
    data: UpdateNotificationDeliveryData,
  ): Promise<NotificationDeliveryRecord> {
    for (const notification of this.records) {
      const delivery = notification.deliveries.find((item) => item.id === id)

      if (delivery) {
        Object.assign(delivery, data, { updatedAt: new Date() })
        return delivery
      }
    }

    throw new Error(`Notification delivery ${id} not found`)
  }

  async findDueDeliveries(
    olderThan: Date,
    maxAttempts: number,
    limit: number,
  ): Promise<NotificationDeliveryWithNotification[]> {
    return this.records
      .flatMap((notification) =>
        notification.deliveries.map((delivery) => ({
          ...delivery,
          notification: summary(notification),
        })),
      )
      .filter(
        (delivery) =>
          (delivery.status === 'PENDING' || delivery.status === 'FAILED') &&
          delivery.attempts < maxAttempts &&
          delivery.createdAt <= olderThan,
      )
      .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())
      .slice(0, limit)
  }
}
