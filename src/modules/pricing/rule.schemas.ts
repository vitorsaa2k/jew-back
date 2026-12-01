import { z } from 'zod'
import {
  decimalStringSchema,
  nonNegativeDecimalStringSchema,
  parseDecimal,
} from '../../shared/money/money.ts'

const nameSchema = z.string().trim().min(2).max(100)
const lossSchema = decimalStringSchema.refine((value) => {
  const loss = parseDecimal(value)
  return loss.gte(0) && loss.lte(1)
}, 'Material loss allowance must be between 0 and 1')
const marginSchema = decimalStringSchema.refine((value) => {
  const margin = parseDecimal(value)
  return margin.gte(0) && margin.lte(10)
}, 'Margin percentage must be between 0 and 10')

const auditFields = {
  materialLossAllowance: lossSchema.default('0'),
  laborCost: nonNegativeDecimalStringSchema.default('0'),
  additionalCosts: nonNegativeDecimalStringSchema.default('0'),
  marginPercentage: marginSchema.default('0'),
  manualAdjustment: decimalStringSchema.default('0'),
  isActive: z.boolean().default(true),
}

export const ruleIdParamSchema = z.object({
  id: z.uuid(),
})

export const ruleListQuerySchema = z.object({
  includeInactive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .default(false),
})

export const createPricingRuleSchema = z
  .object({
    name: nameSchema,
    ...auditFields,
    productId: z.uuid().optional(),
    categoryId: z.uuid().optional(),
  })
  .strict()
  .refine((value) => !(value.productId && value.categoryId), {
    message: 'A pricing rule cannot target both a product and a category',
    path: ['productId'],
  })

export const updatePricingRuleSchema = z
  .object({
    name: nameSchema.optional(),
    materialLossAllowance: lossSchema.optional(),
    laborCost: nonNegativeDecimalStringSchema.optional(),
    additionalCosts: nonNegativeDecimalStringSchema.optional(),
    marginPercentage: marginSchema.optional(),
    manualAdjustment: decimalStringSchema.optional(),
    isActive: z.boolean().optional(),
    productId: z.uuid().nullable().optional(),
    categoryId: z.uuid().nullable().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.materialLossAllowance !== undefined ||
      value.laborCost !== undefined ||
      value.additionalCosts !== undefined ||
      value.marginPercentage !== undefined ||
      value.manualAdjustment !== undefined ||
      value.isActive !== undefined ||
      value.productId !== undefined ||
      value.categoryId !== undefined,
    { message: 'At least one field must be provided' },
  )
  .refine((value) => !(value.productId && value.categoryId), {
    message: 'A pricing rule cannot target both a product and a category',
    path: ['productId'],
  })

export type CreatePricingRuleBody = z.infer<typeof createPricingRuleSchema>
export type UpdatePricingRuleBody = z.infer<typeof updatePricingRuleSchema>
