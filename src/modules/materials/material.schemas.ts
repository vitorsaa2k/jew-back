import { z } from 'zod'
import { decimalStringSchema, parseDecimal } from '../../shared/money/money.ts'

const materialCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(32)
  .regex(/^[A-Za-z0-9_-]+$/, 'Material code contains invalid characters')
  .transform((value) => value.toUpperCase())

const purityCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[A-Za-z0-9_-]+$/, 'Purity code contains invalid characters')
  .transform((value) => value.toUpperCase())

const nameSchema = z.string().trim().min(2).max(100)

const factorSchema = decimalStringSchema.refine((value) => {
  const factor = parseDecimal(value)
  return factor.gt(0) && factor.lte(1)
}, 'Purity factor must be greater than zero and at most 1')

export const materialIdParamSchema = z.object({
  id: z.uuid(),
})

export const materialPurityParamsSchema = z.object({
  id: z.uuid(),
  purityId: z.uuid(),
})

export const materialListQuerySchema = z.object({
  includeInactive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .default(false),
})

export const createMaterialSchema = z
  .object({
    code: materialCodeSchema,
    name: nameSchema,
  })
  .strict()

export const updateMaterialSchema = z
  .object({
    name: nameSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.isActive !== undefined, {
    message: 'At least one field must be provided',
  })

export const createMaterialPuritySchema = z
  .object({
    code: purityCodeSchema,
    name: nameSchema,
    factor: factorSchema,
  })
  .strict()

export const updateMaterialPuritySchema = z
  .object({
    name: nameSchema.optional(),
    factor: factorSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.factor !== undefined || value.isActive !== undefined, {
    message: 'At least one field must be provided',
  })

export type CreateMaterialBody = z.infer<typeof createMaterialSchema>
export type UpdateMaterialBody = z.infer<typeof updateMaterialSchema>
export type CreateMaterialPurityBody = z.infer<typeof createMaterialPuritySchema>
export type UpdateMaterialPurityBody = z.infer<typeof updateMaterialPuritySchema>
export type MaterialListQuery = z.infer<typeof materialListQuerySchema>
