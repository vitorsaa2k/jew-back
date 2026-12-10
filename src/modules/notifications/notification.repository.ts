import type {
  NotificationPreferenceInput,
  NotificationPreferenceRecord,
  NotificationRecord,
  NotificationDeliveryRecord,
  NotificationDeliveryWithNotification,
  NotificationListParams,
  NotificationListResult,
} from './notification.types.ts'
import type {
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationType,
} from '../../generated/prisma/enums.ts'

export interface CreateNotificationData {
  userId: string | null
  type: NotificationType
  title: string
  message: string
  data: Record<string, unknown> | null
  dedupeKey: string
  recipientName: string
  recipientEmail: string
  recipientPhone: string | null
}

export interface UpdateNotificationDeliveryData {
  status?: NotificationDeliveryStatus
  attempts?: number
  lastError?: string | null
  providerMessageId?: string | null
  sentAt?: Date | null
}

export interface NotificationRepository {
  create(data: CreateNotificationData): Promise<NotificationRecord>
  findByDedupeKey(dedupeKey: string): Promise<NotificationRecord | null>
  findManyForUser(params: NotificationListParams): Promise<NotificationListResult>
  markRead(id: string, userId: string, readAt: Date): Promise<NotificationRecord | null>
  markAllRead(userId: string, readAt: Date): Promise<number>
  findPreferences(userId: string): Promise<NotificationPreferenceRecord[]>
  upsertPreferences(
    userId: string,
    inputs: NotificationPreferenceInput[],
  ): Promise<NotificationPreferenceRecord[]>
  findDeliveryById(id: string): Promise<NotificationDeliveryWithNotification | null>
  createDelivery(
    notificationId: string,
    channel: NotificationChannel,
    status: NotificationDeliveryStatus,
  ): Promise<NotificationDeliveryRecord>
  updateDelivery(
    id: string,
    data: UpdateNotificationDeliveryData,
  ): Promise<NotificationDeliveryRecord>
  findDueDeliveries(
    olderThan: Date,
    maxAttempts: number,
    limit: number,
  ): Promise<NotificationDeliveryWithNotification[]>
}
