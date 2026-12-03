import { z } from 'zod'
import { positiveDecimalStringSchema } from '../../shared/money/money.ts'

export const customRequestStatusSchema = z.enum([
  'PENDING',
  'UNDER_REVIEW',
  'QUOTED',
  'ACCEPTED',
  'REJECTED',
  'EXPIRED',
])

export const customRequestIdParamSchema = z.object({
  id: z.uuid(),
})

export const customRequestAttachmentParamSchema = z.object({
  id: z.uuid(),
  attachmentId: z.uuid(),
})

export const customRequestListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: customRequestStatusSchema.optional(),
  customerId: z.uuid().optional(),
})

export const createCustomRequestSchema = z
  .object({
    jewelryType: z.string().trim().min(2).max(100),
    materialId: z.uuid().optional(),
    purityId: z.uuid().optional(),
    approximateWeightGrams: positiveDecimalStringSchema.optional(),
    size: z.string().trim().min(1).max(32).optional(),
    description: z.string().trim().min(10).max(5000),
    customizationRequirements: z.string().trim().max(5000).optional(),
  })
  .strict()
  .refine((value) => !value.purityId || value.materialId, {
    message: 'A purity requires a material',
    path: ['purityId'],
  })

export const updateCustomRequestStatusSchema = z
  .object({
    status: z.enum(['UNDER_REVIEW', 'REJECTED']),
  })
  .strict()

export type CreateCustomRequestBody = z.infer<typeof createCustomRequestSchema>
export type UpdateCustomRequestStatusBody = z.infer<typeof updateCustomRequestStatusSchema>
export type CustomRequestListQuery = z.infer<typeof customRequestListQuerySchema>
