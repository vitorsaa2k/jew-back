import type { Decimal } from '../../shared/money/money.ts'

export interface PricingRuleRecord {
  id: string
  name: string
  materialLossAllowance: Decimal
  laborCost: Decimal
  additionalCosts: Decimal
  marginPercentage: Decimal
  manualAdjustment: Decimal
  version: number
  isActive: boolean
  productId: string | null
  categoryId: string | null
  createdAt: Date
  updatedAt: Date
}

export interface CreatePricingRuleInput {
  name: string
  materialLossAllowance: string
  laborCost: string
  additionalCosts: string
  marginPercentage: string
  manualAdjustment: string
  isActive: boolean
  productId?: string
  categoryId?: string
}

export interface UpdatePricingRuleInput {
  name?: string
  materialLossAllowance?: string
  laborCost?: string
  additionalCosts?: string
  marginPercentage?: string
  manualAdjustment?: string
  isActive?: boolean
  productId?: string | null
  categoryId?: string | null
}

export interface PricingRuleDto {
  id: string
  name: string
  materialLossAllowance: string
  laborCost: string
  additionalCosts: string
  marginPercentage: string
  manualAdjustment: string
  version: number
  isActive: boolean
  productId: string | null
  categoryId: string | null
  scope: 'GLOBAL' | 'PRODUCT' | 'CATEGORY'
  createdAt: Date
  updatedAt: Date
}
