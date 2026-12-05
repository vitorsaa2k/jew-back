import type { PrismaClient } from '../../generated/prisma/client.ts'
import type { PricingRuleRepository, RuleScope } from './rule.repository.ts'
import type {
  CreatePricingRuleInput,
  PricingRuleRecord,
  UpdatePricingRuleInput,
} from './rule.types.ts'

function scopeWhere(scope: RuleScope) {
  if (scope.productId) {
    return { productId: scope.productId }
  }

  if (scope.categoryId) {
    return { categoryId: scope.categoryId }
  }

  return { productId: null, categoryId: null }
}

export function createPricingRuleRepository(db: PrismaClient): PricingRuleRepository {
  return {
    findById(id) {
      return db.pricingRule.findUnique({ where: { id } })
    },

    findMany(includeInactive) {
      return db.pricingRule.findMany({
        where: includeInactive ? {} : { isActive: true },
        orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }],
      })
    },

    findActiveByScope(scope: RuleScope): Promise<PricingRuleRecord | null> {
      return db.pricingRule.findFirst({
        where: {
          isActive: true,
          ...scopeWhere(scope),
        },
      })
    },

    findActiveCandidates({ ruleId, productId, categoryId }) {
      const or = [
        ...(ruleId ? [{ id: ruleId }] : []),
        ...(productId ? [{ productId }] : []),
        ...(categoryId ? [{ categoryId }] : []),
        { productId: null, categoryId: null },
      ]

      return db.pricingRule.findMany({
        where: {
          isActive: true,
          OR: or,
        },
        orderBy: { updatedAt: 'desc' },
      })
    },

    create(data: CreatePricingRuleInput): Promise<PricingRuleRecord> {
      return db.pricingRule.create({ data })
    },

    update(id: string, data: UpdatePricingRuleInput): Promise<PricingRuleRecord> {
      return db.pricingRule.update({
        where: { id },
        data: {
          ...data,
          version: { increment: 1 },
        },
      })
    },
  }
}
