import { moneyToApi } from '../../shared/money/money.ts'
import type { AdminOrderPaymentDto, OrderPaymentDto } from '../orders/order.types.ts'
import type { PaymentRecord } from './payment.types.ts'

export function toOrderPaymentDto(payment: PaymentRecord): OrderPaymentDto {
  return {
    id: payment.id,
    method: payment.method,
    status: payment.status,
    amount: moneyToApi(payment.amount, payment.currency),
    currency: payment.currency,
    instructions: payment.instructions ?? null,
    paidAt: payment.paidAt,
    failedAt: payment.failedAt,
    refundedAt: payment.refundedAt,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  }
}

export function toAdminOrderPaymentDto(payment: PaymentRecord): AdminOrderPaymentDto {
  return {
    ...toOrderPaymentDto(payment),
    provider: payment.provider,
    providerPaymentId: payment.providerPaymentId,
    metadata: payment.metadata ?? null,
  }
}
