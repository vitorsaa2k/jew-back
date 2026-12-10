import type { NotificationRecord } from './notification.types.ts'
import type { NotificationDto } from './notification.types.ts'

export function toNotificationDto(record: NotificationRecord): NotificationDto {
  return {
    id: record.id,
    type: record.type,
    title: record.title,
    message: record.message,
    data: record.data,
    readAt: record.readAt,
    isRead: record.readAt !== null,
    createdAt: record.createdAt,
  }
}
