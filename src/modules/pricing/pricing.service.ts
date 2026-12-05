import { env } from '../../config/env.ts'
import { ServiceUnavailableError, ValidationError } from '../../shared/errors/app-error.ts'
import type { MetalRateRepository } from './rate.repository.ts'
import type { PricingRuleRepository } from './rule.repository.ts'
import { calculateFixedPrice, calculateMaterialPrice } from './pricing-engine.ts'
import type {
  PricingProductContext,
  PricingVariantContext,
  VariantPriceResult,
} from './pricing.types.ts'

export interface CalculateVariantPriceInput {
  variant: PricingVariantContext
  product: PricingProductContext
  quantity?: number
  asOf?: Date
  includeInternal?: boolean
  currency?: string
}

export interface PricingService {
  calculateVariant(input: CalculateVariantPriceInput): Promise<VariantPriceResult>
}

export interface PricingServiceDeps {
  rates: MetalRateRepository
  rules: PricingRuleRepository
}

function assertQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    throw new ValidationError('Quantity must be an integer between 1 and 100')
  }
}

export function createPricingService({ rates, rules }: PricingServiceDeps): PricingService {
  return {
    async calculateVariant({
      variant,
      product,
      quantity = 1,
      asOf = new Date(),
      includeInternal = false,
      currency = env.DEFAULT_CURRENCY,
    }) {
      assertQuantity(quantity)

      if (product.productType === 'CUSTOM_ORDER' && !variant.fixedPrice) {
        return {
          price: null,
          priceOnRequest: true,
          priceUnavailable: false,
        }
      }

      if (variant.fixedPrice) {
        const breakdown = calculateFixedPrice({
          fixedPrice: variant.fixedPrice,
          currency,
          quantity,
        })

        return {
          price: {
            currency,
            quantity,
            unitPrice: breakdown.unitPrice,
            totalPrice: breakdown.totalPrice,
            priceSource: 'FIXED_PRICE',
          },
          priceOnRequest: false,
          priceUnavailable: false,
          ...(includeInternal ? { breakdown } : {}),
        }
      }

      if (product.productType === 'FIXED_PRICE') {
        throw new ValidationError('Fixed-price variants require a fixed price')
      }

      if (!variant.material || !variant.material.isActive) {
        throw new ValidationError('Variant material is missing or inactive')
      }

      if (!variant.purity || !variant.purity.isActive) {
        throw new ValidationError('Variant purity is missing or inactive')
      }

      if (variant.purity.materialId !== variant.material.id) {
        throw new ValidationError('Variant purity does not belong to the selected material')
      }

      if (!variant.estimatedWeightGrams || variant.estimatedWeightGrams.lte(0)) {
        throw new ValidationError('Variant weight must be greater than zero')
      }

      const rate = await rates.findLatest(variant.material.id, currency, asOf)

      if (!rate) {
        throw new ServiceUnavailableError('Metal reference rate is not available')
      }

      const candidates = await rules.findActiveCandidates({
        ruleId: variant.pricingRuleId,
        productId: product.id,
        categoryId: product.categoryId,
      })

      const rule =
        candidates.find((candidate) => candidate.id === variant.pricingRuleId) ??
        candidates.find((candidate) => candidate.productId === product.id) ??
        candidates.find((candidate) => candidate.categoryId === product.categoryId) ??
        candidates.find((candidate) => candidate.productId === null && candidate.categoryId === null)

      if (!rule) {
        throw new ValidationError('No active pricing rule applies to this variant')
      }

      const breakdown = calculateMaterialPrice({
        weightGrams: variant.estimatedWeightGrams,
        referencePricePerGram: rate.pricePerGram,
        purityFactor: variant.purity.factor,
        materialLossAllowance: rule.materialLossAllowance,
        laborCost: rule.laborCost,
        additionalCosts: rule.additionalCosts,
        marginPercentage: rule.marginPercentage,
        manualAdjustment: rule.manualAdjustment,
        currency,
        quantity,
      })

      return {
        price: {
          currency,
          quantity,
          unitPrice: breakdown.unitPrice,
          totalPrice: breakdown.totalPrice,
          priceSource: 'MATERIAL_BASED',
        },
        priceOnRequest: false,
        priceUnavailable: false,
        ...(includeInternal ? { breakdown } : {}),
        rateId: rate.id,
        rateRecordedAt: rate.recordedAt,
        rateSource: rate.source,
        pricingRuleId: rule.id,
        pricingRuleName: rule.name,
        pricingRuleVersion: rule.version,
      }
    },
  }
}
