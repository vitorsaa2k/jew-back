import { decimalToApi } from '../../shared/money/money.ts'
import type { QuotationDto, QuotationRecord } from './quotation.types.ts'

export function toQuotationDto(quotation: QuotationRecord): QuotationDto {
  const subtotal = quotation.materialCost
    .plus(quotation.laborCost)
    .plus(quotation.additionalCosts)

  return {
    id: quotation.id,
    customer: quotation.customer,
    customRequest: quotation.customRequest,
    status: quotation.status,
    jewelryType: quotation.jewelryType,
    description: quotation.description,
    customizationRequirements: quotation.customizationRequirements,
    material: quotation.material,
    purity: quotation.purity,
    weightGrams: quotation.weightGrams ? decimalToApi(quotation.weightGrams, 4) : null,
    breakdown: {
      currency: quotation.currency,
      materialCost: decimalToApi(quotation.materialCost, 4),
      laborCost: decimalToApi(quotation.laborCost, 4),
      additionalCosts: decimalToApi(quotation.additionalCosts, 4),
      discount: decimalToApi(quotation.discount, 4),
      manualAdjustment: decimalToApi(quotation.manualAdjustment, 4),
      subtotal: decimalToApi(subtotal, 4),
      finalPrice: decimalToApi(quotation.finalPrice, 4),
    },
    estimatedDeliveryDays: quotation.estimatedDeliveryDays,
    expiresAt: quotation.expiresAt,
    notes: quotation.notes,
    sentAt: quotation.sentAt,
    acceptedAt: quotation.acceptedAt,
    rejectedAt: quotation.rejectedAt,
    createdAt: quotation.createdAt,
    updatedAt: quotation.updatedAt,
  }
}
