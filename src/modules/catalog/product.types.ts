import type { Decimal } from '../../shared/money/money.ts'
import type { ProductType } from '../../generated/prisma/enums.ts'

export interface ProductImageRecord {
  id: string
  productId: string
  url: string
  altText: string | null
  sortOrder: number
  createdAt: Date
}

export interface ProductVariantRecord {
  id: string
  productId: string
  name: string
  materialId: string | null
  purityId: string | null
  availableSizes: string[]
  estimatedWeightGrams: Decimal | null
  fixedPrice: Decimal | null
  pricingRuleId: string | null
  isActive: boolean
  createdAt: Date
  updatedAt: Date
  material: {
    id: string
    code: string
    name: string
    isActive: boolean
  } | null
  purity: {
    id: string
    materialId: string
    code: string
    name: string
    factor: Decimal
    isActive: boolean
  } | null
}

export interface ProductCategorySummary {
  id: string
  name: string
  slug: string
  isActive: boolean
}

export interface ProductRecord {
  id: string
  name: string
  description: string | null
  categoryId: string | null
  category: ProductCategorySummary | null
  productType: ProductType
  isPublished: boolean
  isArchived: boolean
  estimatedProductionDays: number | null
  createdAt: Date
  updatedAt: Date
  images: ProductImageRecord[]
  variants: ProductVariantRecord[]
}

export interface CreateProductImageData {
  url: string
  altText?: string | null
  sortOrder: number
}

export interface CreateProductVariantData {
  name: string
  materialId?: string | null
  purityId?: string | null
  availableSizes: string[]
  estimatedWeightGrams?: string | null
  fixedPrice?: string | null
  pricingRuleId?: string | null
  isActive: boolean
}

export interface CreateProductData {
  name: string
  description?: string | null
  categoryId?: string | null
  productType: ProductType
  isPublished: boolean
  estimatedProductionDays?: number | null
  images: CreateProductImageData[]
  variants: CreateProductVariantData[]
}

export interface UpdateProductData {
  name?: string
  description?: string | null
  categoryId?: string | null
  productType?: ProductType
  isPublished?: boolean
  isArchived?: boolean
  estimatedProductionDays?: number | null
  images?: CreateProductImageData[]
  variants?: CreateProductVariantData[]
}

export type ProductSort =
  | 'newest'
  | 'oldest'
  | 'name_asc'
  | 'name_desc'
  | 'price_asc'
  | 'price_desc'

export interface ProductListParams {
  skip: number
  take: number
  categoryId?: string
  categorySlug?: string
  productType?: ProductType
  search?: string
  materialId?: string
  materialCode?: string
  activeVariantsOnly?: boolean
  sort?: ProductSort
  includeUnpublished: boolean
  includeArchived: boolean
}

export interface ProductListResult {
  items: ProductRecord[]
  total: number
}

export interface PublicProductPriceDto {
  currency: string
  amount: string
}

export interface PublicProductVariantDto {
  id: string
  name: string
  material: {
    id: string
    code: string
    name: string
  } | null
  purity: {
    id: string
    code: string
    name: string
    factor: string
  } | null
  availableSizes: string[]
  estimatedWeightGrams: string | null
  price: PublicProductPriceDto | null
  priceOnRequest: boolean
  priceUnavailable: boolean
}

export interface PublicProductDto {
  id: string
  name: string
  description: string | null
  category: {
    id: string
    name: string
    slug: string
  } | null
  productType: ProductType
  estimatedProductionDays: number | null
  images: {
    id: string
    url: string
    altText: string | null
    sortOrder: number
  }[]
  variants: PublicProductVariantDto[]
  createdAt: Date
  updatedAt: Date
}

export interface AdminProductVariantDto {
  id: string
  name: string
  materialId: string | null
  purityId: string | null
  material: PublicProductVariantDto['material']
  purity: PublicProductVariantDto['purity']
  availableSizes: string[]
  estimatedWeightGrams: string | null
  fixedPrice: string | null
  pricingRuleId: string | null
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

export interface AdminProductDto {
  id: string
  name: string
  description: string | null
  categoryId: string | null
  category: ProductCategorySummary | null
  productType: ProductType
  isPublished: boolean
  isArchived: boolean
  estimatedProductionDays: number | null
  images: ProductImageRecord[]
  variants: AdminProductVariantDto[]
  createdAt: Date
  updatedAt: Date
}

export interface ProductPagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface PublicProductListDto {
  items: PublicProductDto[]
  pagination: ProductPagination
}

export interface AdminProductListDto {
  items: AdminProductDto[]
  pagination: ProductPagination
}
