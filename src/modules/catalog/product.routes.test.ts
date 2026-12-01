import { describe, expect, it } from 'vitest'
import { createTestContext, seedAuthenticatedUser } from '../../test-utils/test-app.ts'
import type { CreateProductData } from './product.types.ts'

type TestContext = Awaited<ReturnType<typeof setup>>
type TestApp = TestContext['app']

interface PublicVariant {
  id: string
  name: string
  price: { currency: string; amount: string } | null
  priceOnRequest: boolean
  priceUnavailable: boolean
  fixedPrice?: string
  isActive?: boolean
  materialId?: string
}

interface PublicProduct {
  id: string
  name: string
  isPublished?: boolean
  isArchived?: boolean
  variants: PublicVariant[]
  images: Array<{ id: string; url: string; altText: string | null; sortOrder: number }>
}

interface ProductBodyResponse {
  data: { product: PublicProduct }
}

interface ProductListResponse {
  data: {
    items: PublicProduct[]
    pagination: { total: number; totalPages: number }
  }
}

interface ErrorBody {
  error: { code: string; message: string }
}

async function setup() {
  const context = createTestContext()
  const manager = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'manager@example.com',
    role: 'MANAGER',
  })
  const employee = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'employee@example.com',
    role: 'EMPLOYEE',
  })
  const category = await context.categories.create({ name: 'Rings', slug: 'rings' })
  const gold = (await context.materials.findByCode('GOLD'))!
  const purity = gold.purities.find((candidate) => candidate.code === '18K')!

  return { ...context, manager, employee, category, gold, purity }
}

function requestInit(method: string, cookie: string | undefined, body?: unknown): RequestInit {
  return {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(cookie ? { cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }
}

async function createProduct(app: TestApp, cookie: string | undefined, body: unknown) {
  const response = await app.request('/api/v1/products', requestInit('POST', cookie, body))
  const parsed = (await response.json()) as ProductBodyResponse & ErrorBody

  return { response, body: parsed }
}

async function seedProduct(context: TestContext, overrides: Partial<CreateProductData> = {}) {
  const data: CreateProductData = {
    name: 'Gold Ring',
    categoryId: context.category.id,
    productType: 'MATERIAL_BASED',
    isPublished: true,
    images: [{ url: 'https://example.com/ring.jpg', sortOrder: 0 }],
    variants: [
      {
        name: '18K Size 16',
        materialId: context.gold.id,
        purityId: context.purity.id,
        availableSizes: ['16'],
        estimatedWeightGrams: '10',
        isActive: true,
      },
    ],
    ...overrides,
  }

  return context.products.create(data)
}

async function seedPricing(context: TestContext) {
  await context.rates.create({
    materialId: context.gold.id,
    pricePerGram: '400',
    currency: 'BRL',
    source: 'manual',
    recordedAt: new Date(),
  })
  await context.rules.create({
    name: 'Global',
    materialLossAllowance: '0.05',
    laborCost: '50',
    additionalCosts: '10',
    marginPercentage: '0.2',
    manualAdjustment: '5',
    isActive: true,
  })
}

async function listProducts(app: TestApp, cookie?: string, query = '') {
  const response = await app.request(
    `/api/v1/products${query}`,
    cookie ? { headers: { cookie } } : {},
  )
  const parsed = (await response.json()) as ProductListResponse & ErrorBody

  return { response, body: parsed }
}

describe('product routes', () => {
  it('hides unpublished and archived products from the public list', async () => {
    const context = await setup()
    await seedProduct(context)
    await seedProduct(context, { name: 'Draft Ring', isPublished: false })
    const archived = await seedProduct(context, { name: 'Old Ring' })
    await context.products.archive(archived.id)

    const result = await listProducts(context.app)

    expect(result.response.status).toBe(200)
    expect(result.body.data.items.map((product) => product.name)).toEqual(['Gold Ring'])
  })

  it('shows unpublished but not archived products to staff', async () => {
    const context = await setup()
    await seedProduct(context)
    await seedProduct(context, { name: 'Draft Ring', isPublished: false })
    const archived = await seedProduct(context, { name: 'Old Ring' })
    await context.products.archive(archived.id)

    const result = await listProducts(context.app, context.manager.cookie)

    expect(result.response.status).toBe(200)
    expect(result.body.data.items.map((product) => product.name).sort()).toEqual([
      'Draft Ring',
      'Gold Ring',
    ])
  })

  it('blocks public includeUnpublished and includeArchived queries', async () => {
    const context = await setup()

    const unpublished = await listProducts(context.app, undefined, '?includeUnpublished=true')
    const archived = await listProducts(context.app, undefined, '?includeArchived=true')

    expect(unpublished.response.status).toBe(403)
    expect(archived.response.status).toBe(403)
  })

  it('marks material prices unavailable when no rate exists', async () => {
    const context = await setup()
    await seedProduct(context)

    const response = await context.app.request('/api/v1/products')
    const body = (await response.json()) as ProductListResponse

    expect(response.status).toBe(200)
    expect(body.data.items[0]?.variants[0]?.price).toBeNull()
    expect(body.data.items[0]?.variants[0]?.priceUnavailable).toBe(true)
  })

  it('returns live public prices without internal cost fields', async () => {
    const context = await setup()
    await seedProduct(context)
    await seedPricing(context)

    const result = await listProducts(context.app)
    const variant = result.body.data.items[0]!.variants[0]!

    expect(variant.price?.amount).toBe('3857.00')
    expect(variant.price?.currency).toBe('BRL')
    expect(variant.priceUnavailable).toBe(false)
    expect(variant.fixedPrice).toBeUndefined()
    expect(variant.isActive).toBeUndefined()
    expect(variant.materialId).toBeUndefined()
  })

  it('returns price-on-request for custom order products', async () => {
    const context = await setup()
    await seedProduct(context, {
      name: 'Custom Pendant',
      productType: 'CUSTOM_ORDER',
      variants: [{ name: 'Custom', availableSizes: [], isActive: true }],
    })

    const response = await context.app.request('/api/v1/products')
    const body = (await response.json()) as ProductListResponse

    expect(body.data.items[0]?.variants[0]?.priceOnRequest).toBe(true)
    expect(body.data.items[0]?.variants[0]?.price).toBeNull()
  })

  it('serves admin detail fields to staff but public detail to anonymous users', async () => {
    const context = await setup()
    const product = await seedProduct(context, { isPublished: false })

    const publicResponse = await context.app.request(`/api/v1/products/${product.id}`)
    const adminResponse = await context.app.request(`/api/v1/products/${product.id}`, {
      headers: { cookie: context.manager.cookie },
    })
    const adminBody = (await adminResponse.json()) as ProductBodyResponse

    expect(publicResponse.status).toBe(404)
    expect(adminResponse.status).toBe(200)
    expect(adminBody.data.product.isPublished).toBe(false)
  })

  it('creates fixed-price products and validates required prices', async () => {
    const context = await setup()

    const invalid = await createProduct(context.app, context.manager.cookie, {
      name: 'Fixed Ring',
      productType: 'FIXED_PRICE',
      variants: [{ name: 'Default' }],
    })
    const valid = await createProduct(context.app, context.manager.cookie, {
      name: 'Fixed Ring',
      productType: 'FIXED_PRICE',
      categoryId: context.category.id,
      isPublished: true,
      images: [
        { url: 'https://example.com/fixed.jpg', altText: 'Fixed ring', sortOrder: 1 },
      ],
      variants: [
        {
          name: 'Size 16',
          availableSizes: ['16'],
          fixedPrice: '299.90',
        },
      ],
    })

    expect(invalid.response.status).toBe(400)
    expect(valid.response.status).toBe(201)
    expect(valid.body.data.product.variants[0]?.fixedPrice).toBe('299.9000')
  })

  it('validates material and purity references', async () => {
    const context = await setup()

    const unknownMaterial = await createProduct(context.app, context.manager.cookie, {
      name: 'Broken Ring',
      productType: 'MATERIAL_BASED',
      variants: [
        {
          name: 'Broken',
          materialId: '00000000-0000-4000-8000-000000000000',
          purityId: context.purity.id,
          estimatedWeightGrams: '10',
        },
      ],
    })
    const mismatchedPurity = await createProduct(context.app, context.manager.cookie, {
      name: 'Mismatched Ring',
      productType: 'MATERIAL_BASED',
      variants: [
        {
          name: 'Mismatched',
          materialId: context.gold.id,
          purityId: '00000000-0000-4000-8000-000000000000',
          estimatedWeightGrams: '10',
        },
      ],
    })

    expect(unknownMaterial.response.status).toBe(404)
    expect(mismatchedPurity.response.status).toBe(400)
  })

  it('requires a weight for active material-based variants', async () => {
    const context = await setup()

    const result = await createProduct(context.app, context.manager.cookie, {
      name: 'Weightless Ring',
      productType: 'MATERIAL_BASED',
      variants: [
        {
          name: 'No Weight',
          materialId: context.gold.id,
          purityId: context.purity.id,
        },
      ],
    })

    expect(result.response.status).toBe(400)
  })

  it('blocks employees from writing products', async () => {
    const context = await setup()

    const result = await createProduct(context.app, context.employee.cookie, {
      name: 'Custom Pendant',
      productType: 'CUSTOM_ORDER',
      variants: [],
    })

    expect(result.response.status).toBe(403)
  })

  it('replaces variants and images on update', async () => {
    const context = await setup()
    const product = await seedProduct(context)

    const response = await context.app.request(
      `/api/v1/products/${product.id}`,
      requestInit('PATCH', context.manager.cookie, {
        name: 'Renamed Ring',
        images: [{ url: 'https://example.com/new.jpg', sortOrder: 0 }],
        variants: [
          {
            name: '18K Size 17',
            materialId: context.gold.id,
            purityId: context.purity.id,
            availableSizes: ['17'],
            estimatedWeightGrams: '12',
          },
        ],
      }),
    )
    const body = (await response.json()) as ProductBodyResponse & ErrorBody

    expect(response.status).toBe(200)
    expect(body.data.product.name).toBe('Renamed Ring')
    expect(body.data.product.images).toHaveLength(1)
    expect(body.data.product.variants[0]?.name).toBe('18K Size 17')
  })

  it('archives products instead of hard deleting them', async () => {
    const context = await setup()
    const product = await seedProduct(context)

    const response = await context.app.request(
      `/api/v1/products/${product.id}`,
      requestInit('DELETE', context.manager.cookie),
    )
    const publicDetail = await context.app.request(`/api/v1/products/${product.id}`)
    const adminDetail = await context.app.request(
      `/api/v1/products/${product.id}?includeArchived=true`,
      { headers: { cookie: context.manager.cookie } },
    )

    expect(response.status).toBe(200)
    expect(publicDetail.status).toBe(404)
    expect(adminDetail.status).toBe(200)
    expect(context.products.records[0]?.isArchived).toBe(true)
  })

  it('filters products by category and product type', async () => {
    const context = await setup()
    await seedProduct(context)
    await seedProduct(context, {
      name: 'Custom Pendant',
      categoryId: null,
      productType: 'CUSTOM_ORDER',
      variants: [{ name: 'Custom', availableSizes: [], isActive: true }],
    })

    const byCategory = await listProducts(
      context.app,
      undefined,
      `?categoryId=${context.category.id}`,
    )
    const byType = await listProducts(context.app, undefined, '?productType=CUSTOM_ORDER')

    expect(byCategory.body.data.items).toHaveLength(1)
    expect(byCategory.body.data.items[0]?.name).toBe('Gold Ring')
    expect(byType.response.status).toBe(200)
    expect(byType.body.data.items[0]?.variants[0]?.priceOnRequest).toBe(true)
  })

  it('returns 404 for missing products and invalid ids', async () => {
    const context = await setup()

    const missing = await context.app.request(
      '/api/v1/products/00000000-0000-4000-8000-000000000000',
    )
    const invalid = await context.app.request('/api/v1/products/not-a-uuid')

    expect(missing.status).toBe(404)
    expect(invalid.status).toBe(400)
  })

  it('rejects unknown pricing rules on variants', async () => {
    const context = await setup()

    const response = await createProduct(context.app, context.manager.cookie, {
      name: 'Rule Ring',
      productType: 'CUSTOM_ORDER',
      variants: [
        {
          name: 'Rule Variant',
          pricingRuleId: '00000000-0000-4000-8000-000000000000',
        },
      ],
    })

    expect(response.response.status).toBe(404)
  })
})
