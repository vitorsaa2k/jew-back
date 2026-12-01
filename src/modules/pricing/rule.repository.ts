import type {
  CreatePricingRuleInput,
  PricingRuleRecord,
  UpdatePricingRuleInput,
} from './rule.types.ts'

export interface RuleScope {
  productId?: string | null
  categoryId?: string | null
}

export interface PricingRuleRepository {
  findById(id: string): Promise<PricingRuleRecord | null>
  findMany(includeInactive: boolean): Promise<PricingRuleRecord[]>
  findActiveByScope(scope: RuleScope): Promise<PricingRuleRecord | null>
  findActiveCandidates(input: {
    ruleId?: string | null
    productId?: string | null
    categoryId?: string | null
  }): Promise<PricingRuleRecord[]>
  create(data: CreatePricingRuleInput): Promise<PricingRuleRecord>
  update(id: string, data: UpdatePricingRuleInput): Promise<PricingRuleRecord>
}
