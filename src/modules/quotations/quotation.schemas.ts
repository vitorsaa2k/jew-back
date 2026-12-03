import { z } from 'zod'
import {
  nonNegativeDecimalStringSchema,
  positiveDecimalStringSchema,
} from '../../shared/money/money.ts'

const currencySchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/, 'Currency must be a three-letter ISO 4217 code')
  .transform((value) => value.toUpperCase())

export const quotationStatusSchema = z.enum([
  'DRAFT',
  'SENT',
  'ACCEPTED',
  'REJECTED',
  'EXPIRED',
])

export const quotationIdParamSchema = z.object({
  id: z.uuid(),
})

export const quotationListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: quotationStatusSchema.optional(),
  customerId: z.uuid().optional(),
  customRequestId: z.uuid().optional(),
})

export const createQuotationSchema = z
  .object({
    customerId: z.uuid().optional(),
    customRequestId: z.uuid().optional(),
    jewelryType: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().min(10).max(5000).optional(),
    customizationRequirements: z.string().trim().max(5000).optional(),
    materialId: z.uuid().optional(),
    purityId: z.uuid().optional(),
    weightGrams: positiveDecimalStringSchema.optional(),
    currency: currencySchema.optional(),
    materialCost: nonNegativeDecimalStringSchema.default('0'),
    laborCost: nonNegativeDecimalStringSchema.default('0'),
    additionalCosts: nonNegativeDecimalStringSchema.default('0'),
    discount: nonNegativeDecimalStringSchema.default('0'),
    manualAdjustment: nonNegativeDecimalStringSchema.default('0'),
    estimatedDeliveryDays: z.number().int().min(0).max(3650).optional(),
    expiresAt: z.coerce.date(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict()
  .refine((value) => value.customerId || value.customRequestId, {
    message: 'Either customerId or customRequestId is required',
    path: ['customerId'],
  })
  .refine((value) => !value.purityId || value.materialId, {
    message: 'A purity requires a material',
    path: ['purityId'],
  })
  .refine((value) => value.jewelryType || value.description || value.customRequestId, {
    message: 'Provide jewelryType or description when not linked to a custom request',
    path: ['jewelryType'],
  })

export const updateQuotationSchema = z
  .object({
    jewelryType: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().min(10).max(5000).nullable().optional(),
    customizationRequirements: z.string().trim().max(5000).nullable().optional(),
    materialId: z.uuid().nullable().optional(),
    purityId: z.uuid().nullable().optional(),
    weightGrams: positiveDecimalStringSchema.nullable().optional(),
    materialCost: nonNegativeDecimalStringSchema.optional(),
    laborCost: nonNegativeDecimalStringSchema.optional(),
    additionalCosts: nonNegativeDecimalStringSchema.optional(),
    discount: nonNegativeDecimalStringSchema.optional(),
    manualAdjustment: nonNegativeDecimalStringSchema.optional(),
    estimatedDeliveryDays: z.number().int().min(0).max(3650).nullable().optional(),
    expiresAt: z.coerce.date().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  })

export type CreateQuotationBody = z.infer<typeof createQuotationSchema>
export type UpdateQuotationBody = z.infer<typeof updateQuotationSchema>
export type QuotationListQuery = z.infer<typeof quotationListQuerySchema>
