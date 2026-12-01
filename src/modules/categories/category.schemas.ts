import { z } from 'zod'

const nameSchema = z.string().trim().min(2).max(100)
const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must use lowercase letters, numbers and hyphens')
const descriptionSchema = z.string().trim().max(2000)

export const categoryIdParamSchema = z.object({
  id: z.uuid(),
})

export const categoryListQuerySchema = z.object({
  includeInactive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .default(false),
})

export const createCategorySchema = z
  .object({
    name: nameSchema,
    slug: slugSchema,
    description: descriptionSchema.optional(),
  })
  .strict()

export const updateCategorySchema = z
  .object({
    name: nameSchema.optional(),
    slug: slugSchema.optional(),
    description: descriptionSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.slug !== undefined ||
      value.description !== undefined ||
      value.isActive !== undefined,
    { message: 'At least one field must be provided' },
  )

export type CreateCategoryBody = z.infer<typeof createCategorySchema>
export type UpdateCategoryBody = z.infer<typeof updateCategorySchema>
