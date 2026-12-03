import { z } from 'zod'
import {
  nonNegativeDecimalStringSchema,
  positiveDecimalStringSchema,
} from '../../shared/money/money.ts'

const nameSchema = z.string().trim().min(2).max(200)
const descriptionSchema = z.string().trim().max(10000)
const productTypeSchema = z.enum(['FIXED_PRICE', 'MATERIAL_BASED', 'CUSTOM_ORDER'])

const sizeSchema = z.string().trim().min(1).max(32)

const availableSizesSchema = z
  .array(sizeSchema)
  .max(50)
  .refine((sizes) => new Set(sizes).size === sizes.length, {
    message: 'Available sizes must be unique',
  })

const imageSchema = z
  .object({
    url: z.url().max(2048),
    altText: z.string().trim().max(200).optional(),
    sortOrder: z.number().int().min(0).max(1000).default(0),
  })
  .strict()

const variantSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    materialId: z.uuid().optional(),
    purityId: z.uuid().optional(),
    availableSizes: availableSizesSchema.default([]),
    estimatedWeightGrams: positiveDecimalStringSchema.optional(),
    fixedPrice: nonNegativeDecimalStringSchema.optional(),
    pricingRuleId: z.uuid().optional(),
    isActive: z.boolean().default(true),
  })
  .strict()
  .refine((variant) => !variant.purityId || variant.materialId, {
    message: 'A purity requires a material',
    path: ['purityId'],
  })

const booleanQuerySchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .default(false)

export const productIdParamSchema = z.object({
  id: z.uuid(),
})

export const productSortSchema = z.enum([
  'newest',
  'oldest',
  'name_asc',
  'name_desc',
  'price_asc',
  'price_desc',
])

export const productListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  categoryId: z.uuid().optional(),
  categorySlug: z.string().trim().min(1).max(200).optional(),
  productType: productTypeSchema.optional(),
  search: z.string().trim().min(1).max(100).optional(),
  materialId: z.uuid().optional(),
  materialCode: z.string().trim().min(1).max(50).optional(),
  sort: productSortSchema.default('newest'),
  includeUnpublished: booleanQuerySchema,
  includeArchived: booleanQuerySchema,
})

export const productDetailQuerySchema = z.object({
  includeArchived: booleanQuerySchema,
})

export const createProductSchema = z
  .object({
    name: nameSchema,
    description: descriptionSchema.optional(),
    categoryId: z.uuid().optional(),
    productType: productTypeSchema,
    isPublished: z.boolean().default(false),
    estimatedProductionDays: z.number().int().min(0).max(3650).optional(),
    images: z.array(imageSchema).max(30).default([]),
    variants: z.array(variantSchema).max(100).default([]),
  })
  .strict()

export const updateProductSchema = z
  .object({
    name: nameSchema.optional(),
    description: descriptionSchema.nullable().optional(),
    categoryId: z.uuid().nullable().optional(),
    productType: productTypeSchema.optional(),
    isPublished: z.boolean().optional(),
    isArchived: z.boolean().optional(),
    estimatedProductionDays: z.number().int().min(0).max(3650).nullable().optional(),
    images: z.array(imageSchema).max(30).optional(),
    variants: z.array(variantSchema).max(100).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.description !== undefined ||
      value.categoryId !== undefined ||
      value.productType !== undefined ||
      value.isPublished !== undefined ||
      value.isArchived !== undefined ||
      value.estimatedProductionDays !== undefined ||
      value.images !== undefined ||
      value.variants !== undefined,
    { message: 'At least one field must be provided' },
  )

export type CreateProductBody = z.infer<typeof createProductSchema>
export type UpdateProductBody = z.infer<typeof updateProductSchema>
export type ProductListQuery = z.infer<typeof productListQuerySchema>
export type ProductVariantInput = z.infer<typeof variantSchema>
