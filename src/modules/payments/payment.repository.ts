import type {
  ApplyPaymentEventData,
  ApplyPaymentEventResult,
  PaymentRecord,
  SetProviderDetailsData,
} from './payment.types.ts'

export interface PaymentRepository {
  findById(id: string): Promise<PaymentRecord | null>
  findByProviderPaymentId(
    provider: string,
    providerPaymentId: string,
  ): Promise<PaymentRecord | null>
  hasProcessedEvent(providerEventId: string): Promise<boolean>
  setProviderDetails(id: string, data: SetProviderDetailsData): Promise<PaymentRecord>
  applyEvent(data: ApplyPaymentEventData): Promise<ApplyPaymentEventResult>
}
