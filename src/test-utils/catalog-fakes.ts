import { randomUUID } from 'node:crypto'
import { Decimal } from '../shared/money/money.ts'
import type { ProductType } from '../generated/prisma/enums.ts'
import type { MaterialRepository } from '../modules/materials/material.repository.ts'
import type {
  CreateMaterialInput,
  CreateMaterialPurityInput,
  MaterialPurityRecord,
  MaterialRecord,
  UpdateMaterialInput,
  UpdateMaterialPurityInput,
} from '../modules/materials/material.types.ts'
import type { CategoryRepository } from '../modules/categories/category.repository.ts'
import type {
  CategoryRecord,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '../modules/categories/category.types.ts'
import type { MetalRateRepository } from '../modules/pricing/rate.repository.ts'
import type {
  CreateMetalRateInput,
  ListMetalRatesParams,
  ListMetalRatesResult,
  MetalRateRecord,
} from '../modules/pricing/rate.types.ts'
import type { PricingRuleRepository, RuleScope } from '../modules/pricing/rule.repository.ts'
import type {
  CreatePricingRuleInput,
  PricingRuleRecord,
  UpdatePricingRuleInput,
} from '../modules/pricing/rule.types.ts'
import type { ProductRepository } from '../modules/catalog/product.repository.ts'
import type {
  AdminProductDto,
  CreateProductData,
  CreateProductVariantData,
  ProductListParams,
  ProductListResult,
  ProductRecord,
  ProductVariantRecord,
  UpdateProductData,
} from '../modules/catalog/product.types.ts'
import { toAdminProductDto } from '../modules/catalog/product.mapper.ts'

export function seedDefaultMaterials(): MaterialRecord[] {
  const now = new Date()
  const goldId = randomUUID()
  const silverId = randomUUID()

  return [
    {
      id: goldId,
      code: 'GOLD',
      name: 'Gold',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      purities: [
        {
          id: randomUUID(),
          materialId: goldId,
          code: '24K',
          name: '24 Karat Gold',
          factor: new Decimal('1.0000'),
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: randomUUID(),
          materialId: goldId,
          code: '18K',
          name: '18 Karat Gold',
          factor: new Decimal('0.7500'),
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: randomUUID(),
          materialId: goldId,
          code: '14K',
          name: '14 Karat Gold',
          factor: new Decimal('0.5833'),
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
    },
    {
      id: silverId,
      code: 'SILVER',
      name: 'Silver',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      purities: [
        {
          id: randomUUID(),
          materialId: silverId,
          code: '999',
          name: 'Fine Silver 999',
          factor: new Decimal('0.9990'),
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: randomUUID(),
          materialId: silverId,
          code: '925',
          name: 'Sterling Silver 925',
          factor: new Decimal('0.9250'),
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
    },
  ]
}

export class InMemoryMaterialRepository implements MaterialRepository {
  readonly records: MaterialRecord[] = []

  constructor(initial: MaterialRecord[] = seedDefaultMaterials()) {
    this.records.push(...initial)
  }

  async findMany(includeInactive: boolean): Promise<MaterialRecord[]> {
    return this.records
      .filter((material) => includeInactive || material.isActive)
      .map((material) => ({
        ...material,
        purities: material.purities
          .filter((purity) => includeInactive || purity.isActive)
          .sort((a, b) => a.code.localeCompare(b.code)),
      }))
      .sort((a, b) => a.code.localeCompare(b.code))
  }

  async findById(id: string, includeInactive: boolean): Promise<MaterialRecord | null> {
    const material = this.records.find((record) => record.id === id)

    if (!material || (!includeInactive && !material.isActive)) {
      return null
    }

    return {
      ...material,
      purities: material.purities
        .filter((purity) => includeInactive || purity.isActive)
        .sort((a, b) => a.code.localeCompare(b.code)),
    }
  }

  async findByCode(code: string): Promise<MaterialRecord | null> {
    return this.records.find((record) => record.code === code) ?? null
  }

  async create(data: CreateMaterialInput): Promise<MaterialRecord> {
    const now = new Date()
    const material: MaterialRecord = {
      id: randomUUID(),
      code: data.code,
      name: data.name,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      purities: [],
    }

    this.records.push(material)
    return material
  }

  async update(id: string, data: UpdateMaterialInput): Promise<MaterialRecord> {
    const material = this.records.find((record) => record.id === id)

    if (!material) {
      throw new Error(`Material ${id} not found`)
    }

    if (data.name !== undefined) {
      material.name = data.name
    }

    if (data.isActive !== undefined) {
      material.isActive = data.isActive
    }

    material.updatedAt = new Date()
    return material
  }

  async findPurityById(materialId: string, purityId: string): Promise<MaterialPurityRecord | null> {
    return (
      this.records
        .find((record) => record.id === materialId)
        ?.purities.find((purity) => purity.id === purityId) ?? null
    )
  }

  async findPurityByCode(materialId: string, code: string): Promise<MaterialPurityRecord | null> {
    return (
      this.records
        .find((record) => record.id === materialId)
        ?.purities.find((purity) => purity.code === code) ?? null
    )
  }

  async createPurity(
    materialId: string,
    data: CreateMaterialPurityInput,
  ): Promise<MaterialPurityRecord> {
    const material = this.records.find((record) => record.id === materialId)

    if (!material) {
      throw new Error(`Material ${materialId} not found`)
    }

    const now = new Date()
    const purity: MaterialPurityRecord = {
      id: randomUUID(),
      materialId,
      code: data.code,
      name: data.name,
      factor: new Decimal(data.factor),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }

    material.purities.push(purity)
    return purity
  }

  async updatePurity(
    materialId: string,
    purityId: string,
    data: UpdateMaterialPurityInput,
  ): Promise<MaterialPurityRecord> {
    const purity = await this.findPurityById(materialId, purityId)

    if (!purity) {
      throw new Error(`Purity ${purityId} not found`)
    }

    if (data.name !== undefined) {
      purity.name = data.name
    }

    if (data.factor !== undefined) {
      purity.factor = new Decimal(data.factor)
    }

    if (data.isActive !== undefined) {
      purity.isActive = data.isActive
    }

    purity.updatedAt = new Date()
    return purity
  }
}

export class InMemoryCategoryRepository implements CategoryRepository {
  readonly records: CategoryRecord[] = []

  async findMany(includeInactive: boolean): Promise<CategoryRecord[]> {
    return this.records
      .filter((category) => includeInactive || category.isActive)
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  async findById(id: string, includeInactive: boolean): Promise<CategoryRecord | null> {
    const category = this.records.find((record) => record.id === id) ?? null

    if (!category || (!includeInactive && !category.isActive)) {
      return null
    }

    return category
  }

  async findBySlug(slug: string): Promise<CategoryRecord | null> {
    return this.records.find((record) => record.slug === slug) ?? null
  }

  async findByName(name: string): Promise<CategoryRecord | null> {
    return this.records.find((record) => record.name === name) ?? null
  }

  async countProducts(_categoryId: string): Promise<number> {
    return 0
  }

  async create(data: CreateCategoryInput): Promise<CategoryRecord> {
    const now = new Date()
    const category: CategoryRecord = {
      id: randomUUID(),
      name: data.name,
      slug: data.slug,
      description: data.description ?? null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }

    this.records.push(category)
    return category
  }

  async update(id: string, data: UpdateCategoryInput): Promise<CategoryRecord> {
    const category = this.records.find((record) => record.id === id)

    if (!category) {
      throw new Error(`Category ${id} not found`)
    }

    if (data.name !== undefined) {
      category.name = data.name
    }

    if (data.slug !== undefined) {
      category.slug = data.slug
    }

    if (data.description !== undefined) {
      category.description = data.description
    }

    if (data.isActive !== undefined) {
      category.isActive = data.isActive
    }

    category.updatedAt = new Date()
    return category
  }

  async delete(id: string): Promise<void> {
    const index = this.records.findIndex((record) => record.id === id)

    if (index >= 0) {
      this.records.splice(index, 1)
    }
  }
}

export class InMemoryMetalRateRepository implements MetalRateRepository {
  readonly records: MetalRateRecord[] = []

  constructor(private readonly materials: InMemoryMaterialRepository) {}

  async create(data: CreateMetalRateInput): Promise<MetalRateRecord> {
    const material = await this.materials.findById(data.materialId, true)

    if (!material) {
      throw new Error(`Material ${data.materialId} not found`)
    }

    const sourceRef = data.sourceRef ?? null

    if (
      sourceRef !== null &&
      this.records.some(
        (record) =>
          record.materialId === data.materialId &&
          record.currency === data.currency &&
          record.source === data.source &&
          record.sourceRef === sourceRef,
      )
    ) {
      throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })
    }

    const rate: MetalRateRecord = {
      id: randomUUID(),
      materialId: data.materialId,
      material: { id: material.id, code: material.code, name: material.name },
      pricePerGram: new Decimal(data.pricePerGram),
      currency: data.currency,
      source: data.source,
      sourceRef,
      recordedAt: data.recordedAt,
      isManual: data.isManual ?? true,
      createdAt: new Date(),
    }

    this.records.push(rate)
    return rate
  }

  async findLatest(
    materialId: string,
    currency: string,
    asOf = new Date(),
  ): Promise<MetalRateRecord | null> {
    const matches = this.records
      .filter(
        (rate) =>
          rate.materialId === materialId &&
          rate.currency === currency &&
          rate.recordedAt.getTime() <= asOf.getTime(),
      )
      .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())

    return matches[0] ?? null
  }

  async findLatestForMaterials(
    materialIds: string[],
    currency: string,
    asOf = new Date(),
  ): Promise<MetalRateRecord[]> {
    const results: MetalRateRecord[] = []

    for (const materialId of materialIds) {
      const latest = await this.findLatest(materialId, currency, asOf)

      if (latest) {
        results.push(latest)
      }
    }

    return results
  }

  async findMany(params: ListMetalRatesParams): Promise<ListMetalRatesResult> {
    let items = [...this.records]

    if (params.materialId) {
      items = items.filter((rate) => rate.materialId === params.materialId)
    }

    if (params.currency) {
      items = items.filter((rate) => rate.currency === params.currency)
    }

    if (params.from) {
      items = items.filter((rate) => rate.recordedAt >= params.from!)
    }

    if (params.to) {
      items = items.filter((rate) => rate.recordedAt <= params.to!)
    }

    items.sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())

    return {
      items: items.slice(params.skip, params.skip + params.take),
      total: items.length,
    }
  }
}

export class InMemoryPricingRuleRepository implements PricingRuleRepository {
  readonly records: PricingRuleRecord[] = []

  async findById(id: string): Promise<PricingRuleRecord | null> {
    return this.records.find((rule) => rule.id === id) ?? null
  }

  async findMany(includeInactive: boolean): Promise<PricingRuleRecord[]> {
    return this.records.filter((rule) => includeInactive || rule.isActive)
  }

  async findActiveByScope(scope: RuleScope): Promise<PricingRuleRecord | null> {
    return (
      this.records.find(
        (rule) =>
          rule.isActive &&
          (scope.productId
            ? rule.productId === scope.productId
            : scope.categoryId
              ? rule.categoryId === scope.categoryId
              : rule.productId === null && rule.categoryId === null),
      ) ?? null
    )
  }

  async findActiveCandidates(input: {
    ruleId?: string | null
    productId?: string | null
    categoryId?: string | null
  }): Promise<PricingRuleRecord[]> {
    return this.records.filter(
      (rule) =>
        rule.isActive &&
        (rule.id === input.ruleId ||
          (input.productId ? rule.productId === input.productId : false) ||
          (input.categoryId ? rule.categoryId === input.categoryId : false) ||
          (rule.productId === null && rule.categoryId === null)),
    )
  }

  async create(data: CreatePricingRuleInput): Promise<PricingRuleRecord> {
    const now = new Date()
    const rule: PricingRuleRecord = {
      id: randomUUID(),
      name: data.name,
      materialLossAllowance: new Decimal(data.materialLossAllowance),
      laborCost: new Decimal(data.laborCost),
      additionalCosts: new Decimal(data.additionalCosts),
      marginPercentage: new Decimal(data.marginPercentage),
      manualAdjustment: new Decimal(data.manualAdjustment),
      version: 1,
      isActive: data.isActive,
      productId: data.productId ?? null,
      categoryId: data.categoryId ?? null,
      createdAt: now,
      updatedAt: now,
    }

    this.records.push(rule)
    return rule
  }

  async update(id: string, data: UpdatePricingRuleInput): Promise<PricingRuleRecord> {
    const rule = this.records.find((record) => record.id === id)

    if (!rule) {
      throw new Error(`Pricing rule ${id} not found`)
    }

    if (data.name !== undefined) {
      rule.name = data.name
    }

    if (data.materialLossAllowance !== undefined) {
      rule.materialLossAllowance = new Decimal(data.materialLossAllowance)
    }

    if (data.laborCost !== undefined) {
      rule.laborCost = new Decimal(data.laborCost)
    }

    if (data.additionalCosts !== undefined) {
      rule.additionalCosts = new Decimal(data.additionalCosts)
    }

    if (data.marginPercentage !== undefined) {
      rule.marginPercentage = new Decimal(data.marginPercentage)
    }

    if (data.manualAdjustment !== undefined) {
      rule.manualAdjustment = new Decimal(data.manualAdjustment)
    }

    if (data.isActive !== undefined) {
      rule.isActive = data.isActive
    }

    if (data.productId !== undefined) {
      rule.productId = data.productId
    }

    if (data.categoryId !== undefined) {
      rule.categoryId = data.categoryId
    }

    rule.version += 1
    rule.updatedAt = new Date()
    return rule
  }
}

export class InMemoryProductRepository implements ProductRepository {
  readonly records: ProductRecord[] = []

  constructor(
    private readonly materials: InMemoryMaterialRepository,
    private readonly categories: InMemoryCategoryRepository,
  ) {}

  private async buildVariant(
    productId: string,
    data: CreateProductVariantData,
    now: Date,
  ): Promise<ProductVariantRecord> {
    const material = data.materialId
      ? await this.materials.findById(data.materialId, true)
      : null
    const purity = material && data.purityId
      ? await this.materials.findPurityById(material.id, data.purityId)
      : null

    return {
      id: randomUUID(),
      productId,
      name: data.name,
      materialId: data.materialId ?? null,
      purityId: data.purityId ?? null,
      availableSizes: [...data.availableSizes],
      estimatedWeightGrams: data.estimatedWeightGrams
        ? new Decimal(data.estimatedWeightGrams)
        : null,
      fixedPrice: data.fixedPrice ? new Decimal(data.fixedPrice) : null,
      pricingRuleId: data.pricingRuleId ?? null,
      isActive: data.isActive,
      createdAt: now,
      updatedAt: now,
      material: material
        ? {
            id: material.id,
            code: material.code,
            name: material.name,
            isActive: material.isActive,
          }
        : null,
      purity: purity
        ? {
            id: purity.id,
            materialId: purity.materialId,
            code: purity.code,
            name: purity.name,
            factor: purity.factor,
            isActive: purity.isActive,
          }
        : null,
    }
  }

  private async buildProduct(data: CreateProductData): Promise<ProductRecord> {
    const now = new Date()
    const id = randomUUID()
    const category = data.categoryId
      ? await this.categories.findById(data.categoryId, true)
      : null

    return {
      id,
      name: data.name,
      description: data.description ?? null,
      categoryId: data.categoryId ?? null,
      category: category
        ? {
            id: category.id,
            name: category.name,
            slug: category.slug,
            isActive: category.isActive,
          }
        : null,
      productType: data.productType,
      isPublished: data.isPublished,
      isArchived: false,
      estimatedProductionDays: data.estimatedProductionDays ?? null,
      createdAt: now,
      updatedAt: now,
      images: data.images.map((image) => ({
        id: randomUUID(),
        productId: id,
        url: image.url,
        altText: image.altText ?? null,
        sortOrder: image.sortOrder,
        createdAt: now,
      })),
      variants: await Promise.all(
        data.variants.map((variant) => this.buildVariant(id, variant, now)),
      ),
    }
  }

  async findMany(params: ProductListParams): Promise<ProductListResult> {
    let items = [...this.records]

    if (!params.includeUnpublished) {
      items = items.filter((product) => product.isPublished)
    }

    if (!params.includeArchived) {
      items = items.filter((product) => !product.isArchived)
    }

    if (params.categoryId) {
      items = items.filter((product) => product.categoryId === params.categoryId)
    }

    if (params.categorySlug) {
      items = items.filter((product) => product.category?.slug === params.categorySlug)
    }

    if (params.productType) {
      items = items.filter((product) => product.productType === params.productType)
    }

    if (params.search) {
      const needle = params.search.toLowerCase()
      items = items.filter(
        (product) =>
          product.name.toLowerCase().includes(needle) ||
          (product.description?.toLowerCase().includes(needle) ?? false),
      )
    }

    if (params.materialId || params.materialCode) {
      items = items.filter((product) =>
        product.variants.some(
          (variant) =>
            (!params.activeVariantsOnly || variant.isActive) &&
            (!params.materialId || variant.materialId === params.materialId) &&
            (!params.materialCode || variant.material?.code === params.materialCode),
        ),
      )
    }

    items.sort((a, b) => {
      if (params.sort === 'oldest') {
        return a.createdAt.getTime() - b.createdAt.getTime()
      }

      if (params.sort === 'name_asc') {
        return a.name.localeCompare(b.name)
      }

      if (params.sort === 'name_desc') {
        return b.name.localeCompare(a.name)
      }

      return b.createdAt.getTime() - a.createdAt.getTime()
    })

    return {
      items: items.slice(params.skip, params.skip + params.take),
      total: items.length,
    }
  }

  async findById(id: string, includeArchived = false): Promise<ProductRecord | null> {
    const product = this.records.find((record) => record.id === id) ?? null

    if (!product || (!includeArchived && product.isArchived)) {
      return null
    }

    return product
  }

  async findByVariantId(variantId: string): Promise<ProductRecord | null> {
    return (
      this.records.find((product) =>
        product.variants.some((variant) => variant.id === variantId),
      ) ?? null
    )
  }

  async create(data: CreateProductData): Promise<ProductRecord> {
    const product = await this.buildProduct(data)
    this.records.push(product)
    return product
  }

  async update(id: string, data: UpdateProductData): Promise<ProductRecord> {
    const product = await this.findById(id, true)

    if (!product) {
      throw new Error(`Product ${id} not found`)
    }

    if (data.name !== undefined) {
      product.name = data.name
    }

    if (data.description !== undefined) {
      product.description = data.description
    }

    if (data.categoryId !== undefined) {
      product.categoryId = data.categoryId

      if (data.categoryId) {
        const category = await this.categories.findById(data.categoryId, true)
        product.category = category
          ? {
              id: category.id,
              name: category.name,
              slug: category.slug,
              isActive: category.isActive,
            }
          : null
      } else {
        product.category = null
      }
    }

    if (data.productType !== undefined) {
      product.productType = data.productType
    }

    if (data.isPublished !== undefined) {
      product.isPublished = data.isPublished
    }

    if (data.isArchived !== undefined) {
      product.isArchived = data.isArchived
    }

    if (data.estimatedProductionDays !== undefined) {
      product.estimatedProductionDays = data.estimatedProductionDays
    }

    const now = new Date()

    if (data.images !== undefined) {
      product.images = data.images.map((image) => ({
        id: randomUUID(),
        productId: id,
        url: image.url,
        altText: image.altText ?? null,
        sortOrder: image.sortOrder,
        createdAt: now,
      }))
    }

    if (data.variants !== undefined) {
      product.variants = await Promise.all(
        data.variants.map((variant) => this.buildVariant(id, variant, now)),
      )
    }

    product.updatedAt = now
    return product
  }

  async archive(id: string): Promise<ProductRecord> {
    const product = await this.findById(id, true)

    if (!product) {
      throw new Error(`Product ${id} not found`)
    }

    product.isArchived = true
    product.isPublished = false
    product.updatedAt = new Date()
    return product
  }

  toAdminDto(product: ProductRecord): AdminProductDto {
    return toAdminProductDto(product)
  }
}

export type { ProductType }
