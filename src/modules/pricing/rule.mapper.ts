import { decimalToApi } from '../../shared/money/money.ts'
import type { PricingRuleDto, PricingRuleRecord } from './rule.types.ts'

export function toPricingRuleDto(rule: PricingRuleRecord): PricingRuleDto {
  return {
    id: rule.id,
    name: rule.name,
    materialLossAllowance: decimalToApi(rule.materialLossAllowance, 4),
    laborCost: decimalToApi(rule.laborCost, 4),
    additionalCosts: decimalToApi(rule.additionalCosts, 4),
    marginPercentage: decimalToApi(rule.marginPercentage, 4),
    manualAdjustment: decimalToApi(rule.manualAdjustment, 4),
    version: rule.version,
    isActive: rule.isActive,
    productId: rule.productId,
    categoryId: rule.categoryId,
    scope: rule.productId ? 'PRODUCT' : rule.categoryId ? 'CATEGORY' : 'GLOBAL',
    createdAt: rule.createdAt,
    updatedAt: rule.updatedAt,
  }
}
