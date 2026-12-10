import { Decimal } from '../../shared/money/money.ts'
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error.ts'
import { hasPermission, PERMISSIONS } from '../../shared/auth/permissions.ts'
import type { AuthenticatedUser } from '../../shared/types/hono.ts'
import type {
  OrderStatus,
  PaymentEventType,
} from '../../generated/prisma/enums.ts'
import type { PaymentProvider } from '../../integrations/payments/payment-provider.ts'
import type {
  AdminOrderDto,
  AdminOrderPaymentDto,
  OrderRecord,
} from '../orders/order.types.ts'
import type { OrderRepository } from '../orders/order.repository.ts'
import type { ProductionTaskGenerator } from '../production/production-task.types.ts'
import {
  noopNotificationPublisher,
  type NotificationPublisher,
} from '../notifications/notification.types.ts'
import { assertPaymentTransition } from '../orders/order-transitions.ts'
import { toAdminOrderDto } from '../orders/order.mapper.ts'
import { toAdminOrderPaymentDto } from './payment.mapper.ts'
import type { PaymentRepository } from './payment.repository.ts'
import type {
  ApplyPaymentEventData,
  PaymentRecord,
  PaymentWebhookEventType,
  VerifiedPaymentWebhook,
} from './payment.types.ts'

export interface PaymentWebhookResult {
  processed: boolean
  duplicate: boolean
  orderId: string
}

export interface ConfirmManualPaymentInput {
  reason?: string
}

export interface ConfirmManualPaymentResult {
  order: AdminOrderDto
  payment: AdminOrderPaymentDto
}

export interface PaymentService {
  readonly providerName: string
  initializeForOrder(order: OrderRecord): Promise<void>
  handleWebhook(
    rawBody: string,
    headers: Record<string, string | undefined>,
  ): Promise<PaymentWebhookResult>
  confirmManual(
    actor: AuthenticatedUser,
    paymentId: string,
    input: ConfirmManualPaymentInput,
  ): Promise<ConfirmManualPaymentResult>
}

export interface PaymentServiceDeps {
  payments: PaymentRepository
  orders: OrderRepository
  provider: PaymentProvider
  production: ProductionTaskGenerator
  notificationPublisher?: NotificationPublisher
  now?: () => Date
}

function targetStatus(type: PaymentWebhookEventType): 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED' {
  switch (type) {
    case 'PAYMENT_SUCCEEDED':
      return 'PAID'
    case 'PAYMENT_FAILED':
      return 'FAILED'
    case 'PAYMENT_REFUNDED':
      return 'REFUNDED'
    case 'PAYMENT_PARTIALLY_REFUNDED':
      return 'PARTIALLY_REFUNDED'
  }
}

const eventTypes: Record<PaymentWebhookEventType, PaymentEventType> = {
  PAYMENT_SUCCEEDED: 'PAYMENT_SUCCEEDED',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  PAYMENT_REFUNDED: 'PAYMENT_REFUNDED',
  PAYMENT_PARTIALLY_REFUNDED: 'PAYMENT_PARTIALLY_REFUNDED',
}

function confirmStatus(
  order: OrderRecord,
  paymentStatus: 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED',
): OrderStatus | undefined {
  if (paymentStatus === 'PAID' && order.status === 'PENDING_PAYMENT') {
    return 'CONFIRMED'
  }

  return undefined
}

export function createPaymentService({
  payments,
  orders,
  provider,
  production,
  notificationPublisher = noopNotificationPublisher,
  now = () => new Date(),
}: PaymentServiceDeps): PaymentService {
  async function applyVerifiedEvent(
    verified: VerifiedPaymentWebhook,
    payment: PaymentRecord,
  ): Promise<{ duplicate: boolean; orderId: string }> {
    if (verified.amount !== null) {
      const amount = new Decimal(verified.amount)

      if (!amount.equals(payment.amount)) {
        throw new ValidationError('Webhook amount does not match the payment amount')
      }
    }

    if (verified.currency !== null && verified.currency !== payment.currency) {
      throw new ValidationError('Webhook currency does not match the payment currency')
    }

    const status = targetStatus(verified.type)
    assertPaymentTransition(payment.status, status)

    const order = await orders.findById(payment.orderId)

    if (!order) {
      throw new NotFoundError('Order not found')
    }

    const data: ApplyPaymentEventData = {
      paymentId: payment.id,
      orderId: order.id,
      providerEventId: verified.providerEventId,
      type: eventTypes[verified.type],
      payload: verified.payload,
      paymentStatus: status,
      orderPaymentStatus: status,
      orderStatus: confirmStatus(order, status),
      source: 'PAYMENT_WEBHOOK',
      occurredAt: now(),
    }

    const result = await payments.applyEvent(data)

    if (!result.duplicate && status === 'PAID') {
      await notificationPublisher.publish({
        type: 'PAYMENT_CONFIRMED',
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerId: order.customerId,
        amount: payment.amount.toFixed(4),
        currency: payment.currency,
      })
    }

    return { duplicate: result.duplicate, orderId: order.id }
  }

  return {
    providerName: provider.name,

    async initializeForOrder(order) {
      const payment = order.payments.at(-1)

      if (!payment || payment.providerPaymentId) {
        return
      }

      const timestamp = now()

      try {
        const created = await provider.createPayment({
          orderId: order.id,
          orderNumber: order.orderNumber,
          amount: payment.amount.toFixed(4),
          currency: payment.currency,
          method: payment.method,
          customer: {
            name: order.customer.name,
            email: order.customer.email,
          },
        })

        await payments.setProviderDetails(payment.id, {
          providerPaymentId: created.providerPaymentId,
          instructions: created.instructions,
          metadata: created.metadata,
          eventId: `created:${payment.id}`,
          occurredAt: timestamp,
        })
      } catch {
        await payments.applyEvent({
          paymentId: payment.id,
          orderId: order.id,
          providerEventId: `init-failed:${payment.id}`,
          type: 'PAYMENT_FAILED',
          payload: { reason: 'Payment provider initialization failed' },
          paymentStatus: 'FAILED',
          orderPaymentStatus: 'FAILED',
          source: 'PAYMENT_WEBHOOK',
          occurredAt: timestamp,
        })
      }
    },

    async handleWebhook(rawBody, headers) {
      const verified = provider.verifyWebhook({ rawBody, headers })
      const payment = await payments.findByProviderPaymentId(
        provider.name,
        verified.providerPaymentId,
      )

      if (!payment) {
        throw new NotFoundError('Payment not found')
      }

      if (await payments.hasProcessedEvent(verified.providerEventId)) {
        await production.ensureTasksForOrder(payment.orderId)

        return {
          processed: false,
          duplicate: true,
          orderId: payment.orderId,
        }
      }

      const result = await applyVerifiedEvent(verified, payment)

      await production.ensureTasksForOrder(result.orderId)

      return {
        processed: !result.duplicate,
        duplicate: result.duplicate,
        orderId: result.orderId,
      }
    },

    async confirmManual(actor, paymentId, input) {
      if (!hasPermission(actor.role, PERMISSIONS.ORDERS_MANAGE)) {
        throw new ForbiddenError('You do not have permission to confirm payments')
      }

      const payment = await payments.findById(paymentId)

      if (!payment) {
        throw new NotFoundError('Payment not found')
      }

      if (payment.method !== 'PAYMENT_ON_PICKUP') {
        throw new ConflictError('Only pickup payments can be confirmed manually')
      }

      const order = await orders.findById(payment.orderId)

      if (!order) {
        throw new NotFoundError('Order not found')
      }

      if (payment.status === 'PAID') {
        await production.ensureTasksForOrder(order.id)

        return {
          order: toAdminOrderDto((await orders.findById(order.id)) ?? order),
          payment: toAdminOrderPaymentDto(payment),
        }
      }

      if (order.status === 'CANCELLED') {
        throw new ConflictError('Cancelled orders cannot receive payments')
      }

      assertPaymentTransition(payment.status, 'PAID')

      const timestamp = now()

      await payments.applyEvent({
        paymentId: payment.id,
        orderId: order.id,
        providerEventId: `manual:${payment.id}`,
        type: 'PAYMENT_CONFIRMED_MANUALLY',
        payload: { reason: input.reason ?? null },
        paymentStatus: 'PAID',
        orderPaymentStatus: 'PAID',
        orderStatus: confirmStatus(order, 'PAID'),
        source: 'PAYMENT_MANUAL',
        actorUserId: actor.id,
        reason: input.reason ?? null,
        occurredAt: timestamp,
      })

      await notificationPublisher.publish({
        type: 'PAYMENT_CONFIRMED',
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerId: order.customerId,
        amount: payment.amount.toFixed(4),
        currency: payment.currency,
      })

      await production.ensureTasksForOrder(order.id)

      const refreshedOrder = await orders.findById(order.id)
      const refreshedPayment = await payments.findById(payment.id)

      if (!refreshedOrder || !refreshedPayment) {
        throw new Error('Payment confirmation did not persist')
      }

      return {
        order: toAdminOrderDto(refreshedOrder),
        payment: toAdminOrderPaymentDto(refreshedPayment),
      }
    },
  }
}
