import { z } from 'zod'
import { positiveDecimalStringSchema } from '../../shared/money/money.ts'

const currencySchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/, 'Currency must be a three-letter ISO 4217 code')
  .transform((value) => value.toUpperCase())

export const createMetalRateSchema = z
  .object({
    materialId: z.uuid(),
    pricePerGram: positiveDecimalStringSchema,
    currency: currencySchema.optional(),
    source: z.string().trim().min(2).max(100).default('manual'),
    recordedAt: z.coerce.date().optional(),
  })
  .strict()

export const listMetalRatesQuerySchema = z
  .object({
    materialId: z.uuid().optional(),
    currency: currencySchema.optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: 'from must be before or equal to to',
    path: ['from'],
  })

export type CreateMetalRateBody = z.infer<typeof createMetalRateSchema>
export type ListMetalRatesQuery = z.infer<typeof listMetalRatesQuerySchema>
