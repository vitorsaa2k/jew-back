import type {
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationType,
} from '../../generated/prisma/enums.ts'

export const NOTIFICATION_TYPES = [
  'NEW_ORDER',
  'PAYMENT_CONFIRMED',
  'ORDER_STATUS_CHANGED',
  'PRODUCTION_STARTED',
  'PRODUCTION_COMPLETED',
  'ORDER_READY',
  'NEW_QUOTATION',
  'QUOTATION_ACCEPTED',
  'PRODUCTION_ASSIGNED',
  'PRODUCTION_PROBLEM',
] as const satisfies readonly NotificationType[]

export const NOTIFICATION_CHANNELS = [
  'EMAIL',
  'WHATSAPP',
] as const satisfies readonly NotificationChannel[]

export type NotificationEvent =
  | {
      type: 'NEW_ORDER'
      orderId: string
      orderNumber: string
      customerId: string
      total: string
      currency: string
    }
  | {
      type: 'PAYMENT_CONFIRMED'
      orderId: string
      orderNumber: string
      customerId: string
      amount: string
      currency: string
    }
  | {
      type: 'ORDER_STATUS_CHANGED'
      orderId: string
      orderNumber: string
      customerId: string
      status: string
    }
  | {
      type: 'PRODUCTION_STARTED'
      orderId: string
      orderNumber: string
      customerId: string
    }
  | {
      type: 'PRODUCTION_COMPLETED'
      orderId: string
      orderNumber: string
      customerId: string
      taskId: string
      itemName: string
    }
  | {
      type: 'ORDER_READY'
      orderId: string
      orderNumber: string
      customerId: string
    }
  | {
      type: 'NEW_QUOTATION'
      quotationId: string
      customerId: string
      description: string
      finalPrice: string
      currency: string
      expiresAt: Date
    }
  | {
      type: 'QUOTATION_ACCEPTED'
      quotationId: string
      customerId: string
      description: string
      finalPrice: string
      currency: string
    }
  | {
      type: 'PRODUCTION_ASSIGNED'
      taskId: string
      employeeId: string
      orderNumber: string
      itemName: string
      assignedAt: Date
    }
  | {
      type: 'PRODUCTION_PROBLEM'
      taskId: string
      activityId: string
      orderId: string
      orderNumber: string
      customerId: string
      itemName: string
      description: string
    }

export interface NotificationPublisher {
  publish(event: NotificationEvent): Promise<void>
}

export const noopNotificationPublisher: NotificationPublisher = {
  async publish() {},
}

export interface NotificationRecipient {
  userId: string | null
  name: string
  email: string
  phone: string | null
}

export interface NotificationSummary {
  id: string
  userId: string | null
  type: NotificationType
  title: string
  message: string
  data: unknown
  dedupeKey: string
  recipientName: string
  recipientEmail: string
  recipientPhone: string | null
  readAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export interface NotificationDeliveryRecord {
  id: string
  notificationId: string
  channel: NotificationChannel
  status: NotificationDeliveryStatus
  attempts: number
  lastError: string | null
  providerMessageId: string | null
  sentAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export interface NotificationRecord extends NotificationSummary {
  deliveries: NotificationDeliveryRecord[]
}

export interface NotificationDeliveryWithNotification extends NotificationDeliveryRecord {
  notification: NotificationSummary
}

export interface NotificationPreferenceRecord {
  id: string
  userId: string
  type: NotificationType
  emailEnabled: boolean
  whatsappEnabled: boolean
  createdAt: Date
  updatedAt: Date
}

export interface NotificationListParams {
  userId: string
  skip: number
  take: number
  unreadOnly: boolean
}

export interface NotificationListResult {
  items: NotificationRecord[]
  total: number
  unreadCount: number
}

export interface NotificationPreferenceInput {
  type: NotificationType
  emailEnabled?: boolean
  whatsappEnabled?: boolean
}

export interface NotificationDto {
  id: string
  type: NotificationType
  title: string
  message: string
  data: unknown
  readAt: Date | null
  isRead: boolean
  createdAt: Date
}

export interface NotificationListDto {
  items: NotificationDto[]
  unreadCount: number
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

export interface NotificationPreferenceDto {
  type: NotificationType
  emailEnabled: boolean
  whatsappEnabled: boolean
}

export interface NotificationPreferencesDto {
  preferences: NotificationPreferenceDto[]
}
