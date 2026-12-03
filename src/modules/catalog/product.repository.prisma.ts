import type { Prisma, PrismaClient } from '../../generated/prisma/client.ts'
import type { ProductRepository } from './product.repository.ts'
import type {
  CreateProductData,
  ProductListParams,
  ProductListResult,
  ProductRecord,
  UpdateProductData,
} from './product.types.ts'

const variantInclude = {
  material: {
    select: { id: true, code: true, name: true, isActive: true },
  },
  purity: {
    select: {
      id: true,
      materialId: true,
      code: true,
      name: true,
      factor: true,
      isActive: true,
    },
  },
} as const

const productInclude = {
  category: {
    select: { id: true, name: true, slug: true, isActive: true },
  },
  images: {
    orderBy: { sortOrder: 'asc' as const },
  },
  variants: {
    include: variantInclude,
    orderBy: { createdAt: 'asc' as const },
  },
} as const

export function createProductRepository(db: PrismaClient): ProductRepository {
  function findById(id: string, includeArchived = false): Promise<ProductRecord | null> {
    return db.product.findFirst({
      where: {
        id,
        ...(includeArchived ? {} : { isArchived: false }),
      },
      include: productInclude,
    })
  }

  return {
    async findMany({
      skip,
      take,
      categoryId,
      categorySlug,
      productType,
      search,
      materialId,
      materialCode,
      activeVariantsOnly,
      sort,
      includeUnpublished,
      includeArchived,
    }: ProductListParams): Promise<ProductListResult> {
      const hasVariantFilter = Boolean(activeVariantsOnly || materialId || materialCode)
      const where: Prisma.ProductWhereInput = {
        ...(includeUnpublished ? {} : { isPublished: true }),
        ...(includeArchived ? {} : { isArchived: false }),
        ...(categoryId ? { categoryId } : {}),
        ...(categorySlug ? { category: { slug: categorySlug } } : {}),
        ...(productType ? { productType } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(hasVariantFilter
          ? {
              variants: {
                some: {
                  ...(activeVariantsOnly ? { isActive: true } : {}),
                  ...(materialId ? { materialId } : {}),
                  ...(materialCode ? { material: { code: materialCode } } : {}),
                },
              },
            }
          : {}),
      }

      const orderBy: Prisma.ProductOrderByWithRelationInput =
        sort === 'oldest'
          ? { createdAt: 'asc' }
          : sort === 'name_asc'
            ? { name: 'asc' }
            : sort === 'name_desc'
              ? { name: 'desc' }
              : { createdAt: 'desc' }

      const [items, total] = await db.$transaction([
        db.product.findMany({
          where,
          include: productInclude,
          orderBy,
          skip,
          take,
        }),
        db.product.count({ where }),
      ])

      return { items, total }
    },

    findById,

    findByVariantId(variantId) {
      return db.product.findFirst({
        where: {
          variants: { some: { id: variantId } },
        },
        include: productInclude,
      })
    },

    async create(data: CreateProductData) {
      const product = await db.product.create({
        data: {
          name: data.name,
          description: data.description,
          categoryId: data.categoryId,
          productType: data.productType,
          isPublished: data.isPublished,
          estimatedProductionDays: data.estimatedProductionDays,
          images: { create: data.images },
          variants: {
            create: data.variants.map((variant) => ({
              name: variant.name,
              materialId: variant.materialId,
              purityId: variant.purityId,
              availableSizes: variant.availableSizes,
              estimatedWeightGrams: variant.estimatedWeightGrams,
              fixedPrice: variant.fixedPrice,
              pricingRuleId: variant.pricingRuleId,
              isActive: variant.isActive,
            })),
          },
        },
      })

      const created = await findById(product.id, true)

      if (!created) {
        throw new Error(`Product ${product.id} not found after create`)
      }

      return created
    },

    async update(id: string, data: UpdateProductData) {
      await db.$transaction(async (tx) => {
        await tx.product.update({
          where: { id },
          data: {
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.description !== undefined ? { description: data.description } : {}),
            ...(data.categoryId !== undefined ? { categoryId: data.categoryId } : {}),
            ...(data.productType !== undefined ? { productType: data.productType } : {}),
            ...(data.isPublished !== undefined ? { isPublished: data.isPublished } : {}),
            ...(data.isArchived !== undefined ? { isArchived: data.isArchived } : {}),
            ...(data.estimatedProductionDays !== undefined
              ? { estimatedProductionDays: data.estimatedProductionDays }
              : {}),
          },
        })

        if (data.images !== undefined) {
          await tx.productImage.deleteMany({ where: { productId: id } })

          if (data.images.length > 0) {
            await tx.productImage.createMany({
              data: data.images.map((image) => ({
                productId: id,
                url: image.url,
                altText: image.altText,
                sortOrder: image.sortOrder,
              })),
            })
          }
        }

        if (data.variants !== undefined) {
          await tx.productVariant.deleteMany({ where: { productId: id } })

          if (data.variants.length > 0) {
            await tx.productVariant.createMany({
              data: data.variants.map((variant) => ({
                productId: id,
                name: variant.name,
                materialId: variant.materialId,
                purityId: variant.purityId,
                availableSizes: variant.availableSizes,
                estimatedWeightGrams: variant.estimatedWeightGrams,
                fixedPrice: variant.fixedPrice,
                pricingRuleId: variant.pricingRuleId,
                isActive: variant.isActive,
              })),
            })
          }
        }
      })

      const updated = await findById(id, true)

      if (!updated) {
        throw new Error(`Product ${id} not found after update`)
      }

      return updated
    },

    async archive(id: string) {
      await db.product.update({
        where: { id },
        data: { isArchived: true, isPublished: false },
      })

      const archived = await findById(id, true)

      if (!archived) {
        throw new Error(`Product ${id} not found after archive`)
      }

      return archived
    },
  }
}
