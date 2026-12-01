import { ConflictError, NotFoundError, ValidationError } from '../../shared/errors/app-error.ts'
import {
  isForeignKeyConstraintError,
  isUniqueConstraintError,
} from '../../shared/database/prisma-errors.ts'
import { toPricingRuleDto } from './rule.mapper.ts'
import type { PricingRuleRepository } from './rule.repository.ts'
import type { CreatePricingRuleBody, UpdatePricingRuleBody } from './rule.schemas.ts'
import type { PricingRuleDto } from './rule.types.ts'

export interface PricingRuleService {
  list(includeInactive: boolean): Promise<PricingRuleDto[]>
  getById(id: string): Promise<PricingRuleDto>
  create(input: CreatePricingRuleBody): Promise<PricingRuleDto>
  update(id: string, input: UpdatePricingRuleBody): Promise<PricingRuleDto>
}

export interface PricingRuleServiceDeps {
  rules: PricingRuleRepository
}

function translateConstraintError(error: unknown): never {
  if (isUniqueConstraintError(error)) {
    throw new ConflictError('An active pricing rule already exists for this scope')
  }

  if (isForeignKeyConstraintError(error)) {
    throw new NotFoundError('Product or category not found')
  }

  throw error
}

export function createPricingRuleService({ rules }: PricingRuleServiceDeps): PricingRuleService {
  return {
    async list(includeInactive) {
      const records = await rules.findMany(includeInactive)
      return records.map(toPricingRuleDto)
    },

    async getById(id) {
      const rule = await rules.findById(id)

      if (!rule) {
        throw new NotFoundError('Pricing rule not found')
      }

      return toPricingRuleDto(rule)
    },

    async create(input) {
      const scope = {
        productId: input.productId ?? null,
        categoryId: input.categoryId ?? null,
      }

      if (input.isActive) {
        const active = await rules.findActiveByScope(scope)

        if (active) {
          throw new ConflictError('An active pricing rule already exists for this scope')
        }
      }

      try {
        return toPricingRuleDto(await rules.create(input))
      } catch (error) {
        translateConstraintError(error)
      }
    },

    async update(id, input) {
      const existing = await rules.findById(id)

      if (!existing) {
        throw new NotFoundError('Pricing rule not found')
      }

      const productId =
        input.productId !== undefined ? input.productId : existing.productId
      const categoryId =
        input.categoryId !== undefined ? input.categoryId : existing.categoryId

      if (productId && categoryId) {
        throw new ValidationError('A pricing rule cannot target both a product and a category')
      }

      const willBeActive = input.isActive ?? existing.isActive

      if (willBeActive) {
        const active = await rules.findActiveByScope({ productId, categoryId })

        if (active && active.id !== id) {
          throw new ConflictError('An active pricing rule already exists for this scope')
        }
      }

      try {
        return toPricingRuleDto(await rules.update(id, input))
      } catch (error) {
        translateConstraintError(error)
      }
    },
  }
}
