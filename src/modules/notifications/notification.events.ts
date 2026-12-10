import type { NotificationType } from '../../generated/prisma/enums.ts'
import type { NotificationEvent } from './notification.types.ts'

export interface NotificationContent {
  type: NotificationType
  title: string
  message: string
  data: Record<string, unknown>
}

export type NotificationAudience =
  | { kind: 'staff' }
  | { kind: 'customer'; customerId: string }
  | { kind: 'employee'; employeeId: string }

function humanizeStatus(status: string): string {
  const lower = status.replaceAll('_', ' ').toLowerCase()
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

export function notificationDedupeKey(event: NotificationEvent): string {
  switch (event.type) {
    case 'NEW_ORDER':
      return `order-created:${event.orderId}`
    case 'PAYMENT_CONFIRMED':
      return `payment-confirmed:${event.orderId}`
    case 'ORDER_STATUS_CHANGED':
      return `order-status:${event.orderId}:${event.status}`
    case 'PRODUCTION_STARTED':
      return `production-started:${event.orderId}`
    case 'PRODUCTION_COMPLETED':
      return `production-completed:${event.taskId}`
    case 'ORDER_READY':
      return `order-ready:${event.orderId}`
    case 'NEW_QUOTATION':
      return `quotation-sent:${event.quotationId}`
    case 'QUOTATION_ACCEPTED':
      return `quotation-accepted:${event.quotationId}`
    case 'PRODUCTION_ASSIGNED':
      return `production-assigned:${event.taskId}:${event.employeeId}:${event.assignedAt.toISOString()}`
    case 'PRODUCTION_PROBLEM':
      return `production-problem:${event.activityId}`
  }
}

export function notificationAudience(event: NotificationEvent): NotificationAudience {
  switch (event.type) {
    case 'NEW_ORDER':
    case 'QUOTATION_ACCEPTED':
      return { kind: 'staff' }
    case 'PAYMENT_CONFIRMED':
    case 'ORDER_STATUS_CHANGED':
    case 'PRODUCTION_STARTED':
    case 'PRODUCTION_COMPLETED':
    case 'ORDER_READY':
    case 'NEW_QUOTATION':
      return { kind: 'customer', customerId: event.customerId }
    case 'PRODUCTION_ASSIGNED':
      return { kind: 'employee', employeeId: event.employeeId }
    case 'PRODUCTION_PROBLEM':
      return { kind: 'staff' }
  }
}

export function buildNotificationContent(
  event: NotificationEvent,
  customerName: string | null,
): NotificationContent {
  switch (event.type) {
    case 'NEW_ORDER':
      return {
        type: 'NEW_ORDER',
        title: 'New order',
        message: `New order ${event.orderNumber} placed by ${customerName ?? 'a customer'} for ${event.total} ${event.currency}.`,
        data: {
          orderId: event.orderId,
          orderNumber: event.orderNumber,
          customerId: event.customerId,
          total: event.total,
          currency: event.currency,
        },
      }

    case 'PAYMENT_CONFIRMED':
      return {
        type: 'PAYMENT_CONFIRMED',
        title: 'Payment confirmed',
        message: `Payment of ${event.amount} ${event.currency} confirmed for order ${event.orderNumber}.`,
        data: {
          orderId: event.orderId,
          orderNumber: event.orderNumber,
          amount: event.amount,
          currency: event.currency,
        },
      }

    case 'ORDER_STATUS_CHANGED':
      return {
        type: 'ORDER_STATUS_CHANGED',
        title: 'Order status updated',
        message: `Order ${event.orderNumber} is now ${humanizeStatus(event.status)}.`,
        data: {
          orderId: event.orderId,
          orderNumber: event.orderNumber,
          status: event.status,
        },
      }

    case 'PRODUCTION_STARTED':
      return {
        type: 'PRODUCTION_STARTED',
        title: 'Production started',
        message: `Production started for order ${event.orderNumber}.`,
        data: { orderId: event.orderId, orderNumber: event.orderNumber },
      }

    case 'PRODUCTION_COMPLETED':
      return {
        type: 'PRODUCTION_COMPLETED',
        title: 'Production completed',
        message: `Production completed for ${event.itemName} in order ${event.orderNumber}.`,
        data: {
          orderId: event.orderId,
          orderNumber: event.orderNumber,
          taskId: event.taskId,
          itemName: event.itemName,
        },
      }

    case 'ORDER_READY':
      return {
        type: 'ORDER_READY',
        title: 'Order ready',
        message: `Order ${event.orderNumber} is ready.`,
        data: { orderId: event.orderId, orderNumber: event.orderNumber },
      }

    case 'NEW_QUOTATION':
      return {
        type: 'NEW_QUOTATION',
        title: 'New quotation',
        message: `A quotation for ${event.description} is available: ${event.finalPrice} ${event.currency}, valid until ${event.expiresAt.toISOString()}.`,
        data: {
          quotationId: event.quotationId,
          finalPrice: event.finalPrice,
          currency: event.currency,
          expiresAt: event.expiresAt.toISOString(),
        },
      }

    case 'QUOTATION_ACCEPTED':
      return {
        type: 'QUOTATION_ACCEPTED',
        title: 'Quotation accepted',
        message: `${customerName ?? 'A customer'} accepted the quotation for ${event.description} (${event.finalPrice} ${event.currency}).`,
        data: {
          quotationId: event.quotationId,
          customerId: event.customerId,
          finalPrice: event.finalPrice,
          currency: event.currency,
        },
      }

    case 'PRODUCTION_ASSIGNED':
      return {
        type: 'PRODUCTION_ASSIGNED',
        title: 'Production task assigned',
        message: `Production task ${event.itemName} from order ${event.orderNumber} was assigned to you.`,
        data: {
          taskId: event.taskId,
          orderNumber: event.orderNumber,
          itemName: event.itemName,
        },
      }

    case 'PRODUCTION_PROBLEM':
      return {
        type: 'PRODUCTION_PROBLEM',
        title: 'Production problem reported',
        message: `Problem reported for ${event.itemName} in order ${event.orderNumber}: ${event.description}`,
        data: {
          taskId: event.taskId,
          activityId: event.activityId,
          orderId: event.orderId,
          orderNumber: event.orderNumber,
          description: event.description,
        },
      }
  }
}
