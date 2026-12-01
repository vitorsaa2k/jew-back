import type {
  CreateProductData,
  ProductListParams,
  ProductListResult,
  ProductRecord,
  UpdateProductData,
} from './product.types.ts'

export interface ProductRepository {
  findMany(params: ProductListParams): Promise<ProductListResult>
  findById(id: string, includeArchived?: boolean): Promise<ProductRecord | null>
  findByVariantId(variantId: string): Promise<ProductRecord | null>
  create(data: CreateProductData): Promise<ProductRecord>
  update(id: string, data: UpdateProductData): Promise<ProductRecord>
  archive(id: string): Promise<ProductRecord>
}
