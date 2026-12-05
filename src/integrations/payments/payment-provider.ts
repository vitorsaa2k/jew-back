import type { PaymentMethod } from '../../generated/prisma/enums.ts'
import type {
  CreatedProviderPayment,
  VerifiedPaymentWebhook,
} from '../../modules/payments/payment.types.ts'

export interface CreateProviderPaymentInput {
  orderId: string
  orderNumber: string
  amount: string
  currency: string
  method: PaymentMethod
  customer: {
    name: string
    email: string
  }
}

export interface PaymentProvider {
  readonly name: string
  createPayment(input: CreateProviderPaymentInput): Promise<CreatedProviderPayment>
  verifyWebhook(input: {
    rawBody: string
    headers: Record<string, string | undefined>
  }): VerifiedPaymentWebhook
}
