import type { Decimal } from '../../shared/money/money.ts'
import type { ProductType } from '../../generated/prisma/enums.ts'

export interface PricingMaterialContext {
  id: string
  code: string
  name: string
  isActive: boolean
}

export interface PricingPurityContext {
  id: string
  materialId: string
  code: string
  name: string
  factor: Decimal
  isActive: boolean
}

export interface PricingProductContext {
  id: string
  categoryId: string | null
  productType: ProductType
  isPublished: boolean
  isArchived: boolean
}

export interface PricingVariantContext {
  id: string
  productId: string
  name: string
  materialId: string | null
  purityId: string | null
  estimatedWeightGrams: Decimal | null
  fixedPrice: Decimal | null
  pricingRuleId: string | null
  isActive: boolean
  material: PricingMaterialContext | null
  purity: PricingPurityContext | null
}

export interface PricingFormulaInput {
  weightGrams: Decimal | string
  referencePricePerGram: Decimal | string
  purityFactor: Decimal | string
  materialLossAllowance: Decimal | string
  laborCost: Decimal | string
  additionalCosts: Decimal | string
  marginPercentage: Decimal | string
  manualAdjustment: Decimal | string
  currency: string
  quantity: number
}

export interface MaterialPricingBreakdown {
  priceSource: 'MATERIAL_BASED'
  currency: string
  quantity: number
  weightGrams: string
  referencePricePerGram: string
  purityFactor: string
  materialLossAllowance: string
  metalCost: string
  laborCost: string
  additionalCosts: string
  baseCost: string
  marginPercentage: string
  manualAdjustment: string
  unroundedUnitPrice: string
  unitPrice: string
  totalPrice: string
  currencyFractionDigits: number
  roundingMode: 'HALF_UP'
}

export interface FixedPricingBreakdown {
  priceSource: 'FIXED_PRICE'
  currency: string
  quantity: number
  unroundedUnitPrice: string
  unitPrice: string
  totalPrice: string
  currencyFractionDigits: number
  roundingMode: 'HALF_UP'
}

export type PricingBreakdown = MaterialPricingBreakdown | FixedPricingBreakdown

export interface PublicPriceDto {
  currency: string
  quantity: number
  unitPrice: string
  totalPrice: string
  priceSource: 'FIXED_PRICE' | 'MATERIAL_BASED'
}

export interface VariantPriceResult {
  price: PublicPriceDto | null
  priceOnRequest: boolean
  priceUnavailable: boolean
  breakdown?: PricingBreakdown
  rateId?: string
  rateRecordedAt?: Date
  rateSource?: string
  pricingRuleId?: string
  pricingRuleName?: string
  pricingRuleVersion?: number
}

export interface PublicCalculationDto {
  productId: string
  variantId: string
  quantity: number
  currency: string
  priceSource: 'FIXED_PRICE' | 'MATERIAL_BASED' | null
  unitPrice: string | null
  totalPrice: string | null
  priceOnRequest: boolean
  calculatedAt: Date
}

export interface AdminCalculationDto extends PublicCalculationDto {
  breakdown?: PricingBreakdown
  rateId?: string
  rateRecordedAt?: Date
  rateSource?: string
  pricingRuleId?: string
  pricingRuleName?: string
  pricingRuleVersion?: number
}
