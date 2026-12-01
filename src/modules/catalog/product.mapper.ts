import { decimalToApi } from '../../shared/money/money.ts'
import type { VariantPriceResult } from '../pricing/pricing.types.ts'
import type {
  AdminProductDto,
  AdminProductVariantDto,
  ProductRecord,
  ProductVariantRecord,
  PublicProductDto,
  PublicProductVariantDto,
} from './product.types.ts'

function toPublicVariantPrice(result: VariantPriceResult | undefined) {
  if (!result) {
    return {
      price: null,
      priceOnRequest: false,
      priceUnavailable: true,
    }
  }

  return {
    price: result.price
      ? { currency: result.price.currency, amount: result.price.unitPrice }
      : null,
    priceOnRequest: result.priceOnRequest,
    priceUnavailable: result.priceUnavailable,
  }
}

function toPublicVariant(
  variant: ProductVariantRecord,
  price: VariantPriceResult | undefined,
): PublicProductVariantDto {
  return {
    id: variant.id,
    name: variant.name,
    material: variant.material
      ? {
          id: variant.material.id,
          code: variant.material.code,
          name: variant.material.name,
        }
      : null,
    purity: variant.purity
      ? {
          id: variant.purity.id,
          code: variant.purity.code,
          name: variant.purity.name,
          factor: decimalToApi(variant.purity.factor, 4),
        }
      : null,
    availableSizes: variant.availableSizes,
    estimatedWeightGrams: variant.estimatedWeightGrams
      ? decimalToApi(variant.estimatedWeightGrams, 4)
      : null,
    ...toPublicVariantPrice(price),
  }
}

export function toPublicProductDto(
  product: ProductRecord,
  prices: Map<string, VariantPriceResult>,
): PublicProductDto {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    category: product.category
      ? {
          id: product.category.id,
          name: product.category.name,
          slug: product.category.slug,
        }
      : null,
    productType: product.productType,
    estimatedProductionDays: product.estimatedProductionDays,
    images: product.images.map((image) => ({
      id: image.id,
      url: image.url,
      altText: image.altText,
      sortOrder: image.sortOrder,
    })),
    variants: product.variants
      .filter((variant) => variant.isActive)
      .map((variant) => toPublicVariant(variant, prices.get(variant.id))),
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  }
}

function toAdminVariant(variant: ProductVariantRecord): AdminProductVariantDto {
  return {
    id: variant.id,
    name: variant.name,
    materialId: variant.materialId,
    purityId: variant.purityId,
    material: variant.material
      ? {
          id: variant.material.id,
          code: variant.material.code,
          name: variant.material.name,
        }
      : null,
    purity: variant.purity
      ? {
          id: variant.purity.id,
          code: variant.purity.code,
          name: variant.purity.name,
          factor: decimalToApi(variant.purity.factor, 4),
        }
      : null,
    availableSizes: variant.availableSizes,
    estimatedWeightGrams: variant.estimatedWeightGrams
      ? decimalToApi(variant.estimatedWeightGrams, 4)
      : null,
    fixedPrice: variant.fixedPrice ? decimalToApi(variant.fixedPrice, 4) : null,
    pricingRuleId: variant.pricingRuleId,
    isActive: variant.isActive,
    createdAt: variant.createdAt,
    updatedAt: variant.updatedAt,
  }
}

export function toAdminProductDto(product: ProductRecord): AdminProductDto {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    categoryId: product.categoryId,
    category: product.category,
    productType: product.productType,
    isPublished: product.isPublished,
    isArchived: product.isArchived,
    estimatedProductionDays: product.estimatedProductionDays,
    images: product.images,
    variants: product.variants.map(toAdminVariant),
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  }
}
