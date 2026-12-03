import { z } from 'zod'
import { productSortSchema } from '../catalog/product.schemas.ts'

const productTypeSchema = z.enum(['FIXED_PRICE', 'MATERIAL_BASED', 'CUSTOM_ORDER'])

export const storeProductListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  categoryId: z.uuid().optional(),
  categorySlug: z.string().trim().min(1).max(200).optional(),
  productType: productTypeSchema.optional(),
  search: z.string().trim().min(1).max(100).optional(),
  materialId: z.uuid().optional(),
  materialCode: z.string().trim().min(1).max(50).optional(),
  sort: productSortSchema.default('newest'),
})

export type StoreProductListQuery = z.infer<typeof storeProductListQuerySchema>
