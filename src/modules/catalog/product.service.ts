import {
  AppError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error.ts'
import {
  isForeignKeyConstraintError,
  isUniqueConstraintError,
} from '../../shared/database/prisma-errors.ts'
import { parseDecimal } from '../../shared/money/money.ts'
import type { Decimal } from '../../shared/money/money.ts'
import type { ProductType } from '../../generated/prisma/enums.ts'
import type { CategoryRepository } from '../categories/category.repository.ts'
import type { MaterialRepository } from '../materials/material.repository.ts'
import type { PricingRuleRepository } from '../pricing/rule.repository.ts'
import type { PricingService } from '../pricing/pricing.service.ts'
import type {
  PricingProductContext,
  PricingVariantContext,
  VariantPriceResult,
} from '../pricing/pricing.types.ts'
import { toAdminProductDto, toPublicProductDto } from './product.mapper.ts'
import type { ProductRepository } from './product.repository.ts'
import type {
  CreateProductBody,
  ProductListQuery,
  ProductVariantInput,
  UpdateProductBody,
} from './product.schemas.ts'
import type {
  AdminProductDto,
  AdminProductListDto,
  ProductRecord,
  ProductVariantRecord,
  PublicProductDto,
  PublicProductListDto,
  UpdateProductData,
} from './product.types.ts'

const PRICE_SORT_LIMIT = 1000

export interface ProductService {
  list(
    query: ProductListQuery,
    canManage: boolean,
  ): Promise<PublicProductListDto | AdminProductListDto>
  getById(
    id: string,
    includeArchived: boolean,
    canManage: boolean,
  ): Promise<PublicProductDto | AdminProductDto>
  create(input: CreateProductBody): Promise<AdminProductDto>
  update(id: string, input: UpdateProductBody): Promise<AdminProductDto>
  delete(id: string): Promise<AdminProductDto>
}

export interface ProductServiceDeps {
  products: ProductRepository
  categories: CategoryRepository
  materials: MaterialRepository
  rules: PricingRuleRepository
  pricing: PricingService
}

interface VariantValidationInput {
  name: string
  materialId?: string | null
  purityId?: string | null
  estimatedWeightGrams?: string | Decimal | null
  fixedPrice?: string | Decimal | null
  isActive: boolean
}

function toPricingProduct(product: ProductRecord): PricingProductContext {
  return {
    id: product.id,
    categoryId: product.categoryId,
    productType: product.productType,
    isPublished: product.isPublished,
    isArchived: product.isArchived,
  }
}

function toPricingVariant(variant: ProductVariantRecord): PricingVariantContext {
  return variant
}

function existingVariantToValidation(variant: ProductVariantRecord): VariantValidationInput {
  return {
    name: variant.name,
    materialId: variant.materialId,
    purityId: variant.purityId,
    estimatedWeightGrams: variant.estimatedWeightGrams,
    fixedPrice: variant.fixedPrice,
    isActive: variant.isActive,
  }
}

function hasPositiveValue(value: string | Decimal | null | undefined): boolean {
  if (value === null || value === undefined) {
    return false
  }

  return parseDecimal(value).gt(0)
}

function isNegativeValue(value: string | Decimal | null | undefined): boolean {
  if (value === null || value === undefined) {
    return false
  }

  return parseDecimal(value).lt(0)
}

function lowestVariantPrice(product: PublicProductDto): Decimal | null {
  let lowest: Decimal | null = null

  for (const variant of product.variants) {
    if (!variant.price) {
      continue
    }

    const amount = parseDecimal(variant.price.amount)

    if (!lowest || amount.lt(lowest)) {
      lowest = amount
    }
  }

  return lowest
}

function compareByPrice(
  left: PublicProductDto,
  right: PublicProductDto,
  direction: 'asc' | 'desc',
): number {
  const leftPrice = lowestVariantPrice(left)
  const rightPrice = lowestVariantPrice(right)

  if (!leftPrice && !rightPrice) {
    return left.name.localeCompare(right.name)
  }

  if (!leftPrice) {
    return 1
  }

  if (!rightPrice) {
    return -1
  }

  const comparison = leftPrice.cmp(rightPrice)

  if (comparison === 0) {
    return left.name.localeCompare(right.name)
  }

  return direction === 'asc' ? comparison : -comparison
}

export function createProductService({
  products,
  categories,
  materials,
  rules,
  pricing,
}: ProductServiceDeps): ProductService {
  async function validateVariant(variant: VariantValidationInput): Promise<void> {
    if (!variant.materialId && !variant.purityId) {
      return
    }

    if (!variant.materialId) {
      throw new ValidationError('A purity requires a material')
    }

    const material = await materials.findById(variant.materialId, true)

    if (!material) {
      throw new NotFoundError('Material not found')
    }

    if (variant.purityId) {
      const purity = await materials.findPurityById(variant.materialId, variant.purityId)

      if (!purity) {
        throw new ValidationError('Purity does not belong to the selected material')
      }
    }
  }

  async function validateVariants(variants: VariantValidationInput[]): Promise<void> {
    for (const variant of variants) {
      await validateVariant(variant)

      if (!variant.name.trim()) {
        throw new ValidationError('Variant name is required')
      }
    }
  }

  async function validatePricingRule(pricingRuleId: string | null | undefined): Promise<void> {
    if (!pricingRuleId) {
      return
    }

    const rule = await rules.findById(pricingRuleId)

    if (!rule) {
      throw new NotFoundError('Pricing rule not found')
    }
  }

  async function validateVariantInputs(variants: ProductVariantInput[]): Promise<void> {
    await validateVariants(variants)

    for (const variant of variants) {
      await validatePricingRule(variant.pricingRuleId)
    }
  }

  function assertConfigured(productType: ProductType, variants: VariantValidationInput[]): void {
    const active = variants.filter((variant) => variant.isActive)

    if (productType === 'FIXED_PRICE') {
      if (active.length === 0) {
        throw new ValidationError('Fixed-price products require at least one active variant')
      }

      for (const variant of active) {
        if (!hasPositiveValue(variant.fixedPrice)) {
          throw new ValidationError('Active fixed-price variants require a positive fixed price')
        }

        if (isNegativeValue(variant.fixedPrice)) {
          throw new ValidationError('Fixed price cannot be negative')
        }
      }
    }

    if (productType === 'MATERIAL_BASED') {
      if (active.length === 0) {
        throw new ValidationError('Material-based products require at least one active variant')
      }

      for (const variant of active) {
        if (!variant.materialId || !variant.purityId) {
          throw new ValidationError('Active material-based variants require a material and purity')
        }

        if (!hasPositiveValue(variant.estimatedWeightGrams)) {
          throw new ValidationError('Active material-based variants require a positive weight')
        }
      }
    }
  }

  async function assertCategory(categoryId: string | null | undefined): Promise<void> {
    if (!categoryId) {
      return
    }

    const category = await categories.findById(categoryId, true)

    if (!category) {
      throw new NotFoundError('Category not found')
    }
  }

  async function priceProduct(product: ProductRecord): Promise<Map<string, VariantPriceResult>> {
    const active = product.variants.filter((variant) => variant.isActive)
    const entries = await Promise.all(
      active.map(async (variant): Promise<[string, VariantPriceResult]> => {
        try {
          const result = await pricing.calculateVariant({
            variant: toPricingVariant(variant),
            product: toPricingProduct(product),
            includeInternal: false,
          })

          return [variant.id, result]
        } catch (error) {
          if (error instanceof AppError) {
            return [
              variant.id,
              { price: null, priceOnRequest: false, priceUnavailable: true },
            ]
          }

          throw error
        }
      }),
    )

    return new Map(entries)
  }

  async function toPublicProduct(product: ProductRecord): Promise<PublicProductDto> {
    return toPublicProductDto(product, await priceProduct(product))
  }

  function translateProductWriteError(error: unknown): never {
    if (isForeignKeyConstraintError(error)) {
      throw new ValidationError('Product references an invalid category, material, purity or rule')
    }

    if (isUniqueConstraintError(error)) {
      throw new ValidationError('Product conflicts with an existing record')
    }

    throw error
  }

  return {
    async list(query, canManage) {
      const skip = (query.page - 1) * query.pageSize
      const includeUnpublished = canManage ? true : false
      const includeArchived = canManage ? query.includeArchived : false
      const priceSort = query.sort === 'price_asc' || query.sort === 'price_desc'

      if (!canManage && priceSort) {
        const { items, total } = await products.findMany({
          skip: 0,
          take: PRICE_SORT_LIMIT + 1,
          categoryId: query.categoryId,
          categorySlug: query.categorySlug,
          productType: query.productType,
          search: query.search,
          materialId: query.materialId,
          materialCode: query.materialCode,
          activeVariantsOnly: true,
          sort: 'newest',
          includeUnpublished,
          includeArchived,
        })

        if (total > PRICE_SORT_LIMIT) {
          throw new ValidationError(
            `Price sorting supports at most ${PRICE_SORT_LIMIT} products. Narrow your filters.`,
          )
        }

        const productsWithPrices = await Promise.all(items.map(toPublicProduct))
        const sorted = productsWithPrices
          .sort((left, right) =>
            compareByPrice(
              left,
              right,
              query.sort === 'price_asc' ? 'asc' : 'desc',
            ),
          )
          .slice(skip, skip + query.pageSize)

        return {
          items: sorted,
          pagination: {
            page: query.page,
            pageSize: query.pageSize,
            total,
            totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
          },
        }
      }

      const { items, total } = await products.findMany({
        skip,
        take: query.pageSize,
        categoryId: query.categoryId,
        categorySlug: query.categorySlug,
        productType: query.productType,
        search: query.search,
        materialId: query.materialId,
        materialCode: query.materialCode,
        activeVariantsOnly: !canManage,
        sort: query.sort,
        includeUnpublished,
        includeArchived,
      })

      const pagination = {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
      }

      if (canManage) {
        return {
          items: items.map(toAdminProductDto),
          pagination,
        }
      }

      return {
        items: await Promise.all(items.map(toPublicProduct)),
        pagination,
      }
    },

    async getById(id, includeArchived, canManage) {
      const product = await products.findById(id, canManage ? includeArchived : false)

      if (!product || (!canManage && (!product.isPublished || product.isArchived))) {
        throw new NotFoundError('Product not found')
      }

      return canManage ? toAdminProductDto(product) : toPublicProduct(product)
    },

    async create(input) {
      await assertCategory(input.categoryId)
      await validateVariantInputs(input.variants)
      assertConfigured(input.productType, input.variants)

      try {
        const product = await products.create({
          name: input.name,
          description: input.description ?? null,
          categoryId: input.categoryId ?? null,
          productType: input.productType,
          isPublished: input.isPublished,
          estimatedProductionDays: input.estimatedProductionDays ?? null,
          images: input.images.map((image) => ({
            url: image.url,
            altText: image.altText ?? null,
            sortOrder: image.sortOrder,
          })),
          variants: input.variants.map((variant) => ({
            name: variant.name,
            materialId: variant.materialId ?? null,
            purityId: variant.purityId ?? null,
            availableSizes: variant.availableSizes,
            estimatedWeightGrams: variant.estimatedWeightGrams ?? null,
            fixedPrice: variant.fixedPrice ?? null,
            pricingRuleId: variant.pricingRuleId ?? null,
            isActive: variant.isActive,
          })),
        })

        return toAdminProductDto(product)
      } catch (error) {
        translateProductWriteError(error)
      }
    },

    async update(id, input) {
      const existing = await products.findById(id, true)

      if (!existing) {
        throw new NotFoundError('Product not found')
      }

      if (input.categoryId !== undefined) {
        await assertCategory(input.categoryId)
      }

      const targetProductType = input.productType ?? existing.productType
      const validationVariants: VariantValidationInput[] = input.variants ?? (
        existing.variants.map(existingVariantToValidation)
      )

      if (input.variants) {
        await validateVariantInputs(input.variants)
      } else {
        await validateVariants(validationVariants)
      }

      assertConfigured(targetProductType, validationVariants)

      const data: UpdateProductData = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.productType !== undefined ? { productType: input.productType } : {}),
        ...(input.isPublished !== undefined ? { isPublished: input.isPublished } : {}),
        ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
        ...(input.estimatedProductionDays !== undefined
          ? { estimatedProductionDays: input.estimatedProductionDays }
          : {}),
        ...(input.images !== undefined
          ? {
              images: input.images.map((image) => ({
                url: image.url,
                altText: image.altText ?? null,
                sortOrder: image.sortOrder,
              })),
            }
          : {}),
        ...(input.variants !== undefined
          ? {
              variants: input.variants.map((variant) => ({
                name: variant.name,
                materialId: variant.materialId ?? null,
                purityId: variant.purityId ?? null,
                availableSizes: variant.availableSizes,
                estimatedWeightGrams: variant.estimatedWeightGrams ?? null,
                fixedPrice: variant.fixedPrice ?? null,
                pricingRuleId: variant.pricingRuleId ?? null,
                isActive: variant.isActive,
              })),
            }
          : {}),
      }

      try {
        return toAdminProductDto(await products.update(id, data))
      } catch (error) {
        translateProductWriteError(error)
      }
    },

    async delete(id) {
      const existing = await products.findById(id, true)

      if (!existing) {
        throw new NotFoundError('Product not found')
      }

      return toAdminProductDto(await products.archive(id))
    },
  }
}
