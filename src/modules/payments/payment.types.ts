import type { Decimal } from '../../shared/money/money.ts'
import type {
  OrderEventSource,
  OrderStatus,
  PaymentEventType,
  PaymentMethod,
  PaymentStatus,
} from '../../generated/prisma/enums.ts'

export interface PaymentEventRecord {
  id: string
  paymentId: string
  providerEventId: string
  type: PaymentEventType
  payload: unknown
  createdAt: Date
}

export interface PaymentRecord {
  id: string
  orderId: string
  method: PaymentMethod
  status: PaymentStatus
  amount: Decimal
  currency: string
  provider: string
  providerPaymentId: string | null
  instructions: unknown
  metadata: unknown
  paidAt: Date | null
  failedAt: Date | null
  refundedAt: Date | null
  createdAt: Date
  updatedAt: Date
  events: PaymentEventRecord[]
}

export interface CreatedProviderPayment {
  providerPaymentId: string
  instructions: unknown
  metadata?: unknown
}

export type PaymentWebhookEventType =
  | 'PAYMENT_SUCCEEDED'
  | 'PAYMENT_FAILED'
  | 'PAYMENT_REFUNDED'
  | 'PAYMENT_PARTIALLY_REFUNDED'

export interface VerifiedPaymentWebhook {
  providerEventId: string
  type: PaymentWebhookEventType
  providerPaymentId: string
  amount: string | null
  currency: string | null
  payload: unknown
}

export interface ApplyPaymentEventData {
  paymentId: string
  orderId: string
  providerEventId: string
  type: PaymentEventType
  payload?: unknown
  paymentStatus: PaymentStatus
  orderPaymentStatus: PaymentStatus
  orderStatus?: OrderStatus
  source: OrderEventSource
  actorUserId?: string | null
  reason?: string | null
  occurredAt: Date
}

export interface ApplyPaymentEventResult {
  duplicate: boolean
}

export interface SetProviderDetailsData {
  providerPaymentId: string
  instructions: unknown
  metadata?: unknown
  eventId: string
  occurredAt: Date
}
