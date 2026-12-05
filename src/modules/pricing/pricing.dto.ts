import { env } from '../../config/env.ts'
import type {
  AdminCalculationDto,
  PublicCalculationDto,
  VariantPriceResult,
} from './pricing.types.ts'

export function toPublicCalculationDto(input: {
  productId: string
  variantId: string
  quantity: number
  result: VariantPriceResult
  calculatedAt?: Date
}): PublicCalculationDto {
  return {
    productId: input.productId,
    variantId: input.variantId,
    quantity: input.quantity,
    currency: input.result.price?.currency ?? env.DEFAULT_CURRENCY,
    priceSource: input.result.price?.priceSource ?? null,
    unitPrice: input.result.price?.unitPrice ?? null,
    totalPrice: input.result.price?.totalPrice ?? null,
    priceOnRequest: input.result.priceOnRequest,
    calculatedAt: input.calculatedAt ?? new Date(),
  }
}

export function toAdminCalculationDto(input: {
  productId: string
  variantId: string
  quantity: number
  result: VariantPriceResult
  calculatedAt?: Date
}): AdminCalculationDto {
  return {
    ...toPublicCalculationDto(input),
    breakdown: input.result.breakdown,
    rateId: input.result.rateId,
    rateRecordedAt: input.result.rateRecordedAt,
    rateSource: input.result.rateSource,
    pricingRuleId: input.result.pricingRuleId,
    pricingRuleName: input.result.pricingRuleName,
    pricingRuleVersion: input.result.pricingRuleVersion,
  }
}
