import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { env } from '../../config/env.ts'
import { createAppDependencies } from '../../container.ts'
import { hashPassword } from '../auth/password.ts'
import { createMetalRateRepository } from '../pricing/rate.repository.prisma.ts'
import { prisma, disconnectDatabase } from '../../shared/database/prisma.ts'

interface CreatedMaterialBody {
  data: { material: { id: string } }
}

interface CreatedPurityBody {
  data: { purity: { id: string } }
}

interface CreatedCategoryBody {
  data: { category: { id: string } }
}

interface CreatedProductBody {
  data: {
    product: {
      id: string
      name: string
      images: Array<{ id: string; url: string }>
      variants: Array<{ id: string; name: string; fixedPrice: string | null }>
    }
  }
}

interface PublicProductBody {
  data: {
    product: {
      variants: Array<{
        price: { amount: string } | null
        priceUnavailable: boolean
      }>
    }
  }
}

interface ProductListBody {
  data: {
    items: Array<{
      variants: Array<{
        price: { amount: string } | null
        priceUnavailable: boolean
        priceOnRequest: boolean
      }>
    }>
  }
}

interface ErrorBody {
  error: { code: string }
}

interface Fixture {
  materialId: string
  purityId: string
  categoryId: string
  productId: string
  variantId: string
}

const deps = createAppDependencies()
const app = createApp(deps)
const rateRepository = createMetalRateRepository(prisma)
let managerCookie = ''

function requestInit(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: {
      cookie: managerCookie,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }
}

async function resetCatalog() {
  await prisma.pricingRule.deleteMany()
  await prisma.metalRate.deleteMany()
  await prisma.product.deleteMany()
  await prisma.productCategory.deleteMany()
  await prisma.material.deleteMany()
}

async function jsonBody<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

async function createFixture(): Promise<Fixture> {
  const materialResponse = await app.request(
    '/api/v1/materials',
    requestInit('POST', { code: 'PLATINUM', name: 'Platinum' }),
  )
  const material = await jsonBody<CreatedMaterialBody>(materialResponse)

  const purityResponse = await app.request(
    `/api/v1/materials/${material.data.material.id}/purities`,
    requestInit('POST', { code: '950', name: 'Platinum 950', factor: '0.9500' }),
  )
  const purity = await jsonBody<CreatedPurityBody>(purityResponse)

  const categoryResponse = await app.request(
    '/api/v1/categories',
    requestInit('POST', { name: 'Rings', slug: 'rings' }),
  )
  const category = await jsonBody<CreatedCategoryBody>(categoryResponse)

  await app.request(
    '/api/v1/pricing/rates',
    requestInit('POST', {
      materialId: material.data.material.id,
      pricePerGram: '120',
      recordedAt: '2020-01-01T00:00:00.000Z',
    }),
  )
  await app.request(
    '/api/v1/pricing/rates',
    requestInit('POST', {
      materialId: material.data.material.id,
      pricePerGram: '200',
      recordedAt: '2020-02-01T00:00:00.000Z',
    }),
  )
  await app.request(
    '/api/v1/pricing/rules',
    requestInit('POST', {
      name: 'Global Pricing',
      materialLossAllowance: '0.1',
      laborCost: '100',
      additionalCosts: '20',
      marginPercentage: '0.5',
    }),
  )

  const productResponse = await app.request(
    '/api/v1/products',
    requestInit('POST', {
      name: 'Platinum Ring',
      categoryId: category.data.category.id,
      productType: 'MATERIAL_BASED',
      isPublished: true,
      images: [{ url: 'https://example.com/platinum.jpg', sortOrder: 0 }],
      variants: [
        {
          name: '950 Size 16',
          materialId: material.data.material.id,
          purityId: purity.data.purity.id,
          availableSizes: ['16'],
          estimatedWeightGrams: '8',
        },
      ],
    }),
  )
  const product = await jsonBody<CreatedProductBody>(productResponse)

  return {
    materialId: material.data.material.id,
    purityId: purity.data.purity.id,
    categoryId: category.data.category.id,
    productId: product.data.product.id,
    variantId: product.data.product.variants[0]!.id,
  }
}

beforeAll(async () => {
  await prisma.session.deleteMany()
  await prisma.user.deleteMany()
  await resetCatalog()

  const passwordHash = await hashPassword('Password123')
  const manager = await prisma.user.create({
    data: {
      name: 'Integration Manager',
      email: 'integration-manager@example.com',
      passwordHash,
      role: 'MANAGER',
    },
  })
  const session = await deps.sessionService.create(manager.id)
  managerCookie = `${env.SESSION_COOKIE_NAME}=${session.token}`
})

beforeEach(async () => {
  await resetCatalog()
})

afterAll(async () => {
  await resetCatalog()
  await prisma.session.deleteMany()
  await prisma.user.deleteMany()
  await disconnectDatabase()
})

describe('catalog database integration', () => {
  it('persists a full catalog and prices the public product from the latest rate', async () => {
    await createFixture()

    const response = await app.request('/api/v1/products')
    const body = await jsonBody<ProductListBody>(response)

    expect(response.status).toBe(200)
    expect(body.data.items).toHaveLength(1)
    expect(body.data.items[0]?.variants[0]?.price?.amount).toBe('2688.00')
    expect(body.data.items[0]?.variants[0]?.priceUnavailable).toBe(false)
  })

  it('selects the latest rate per material', async () => {
    const fixture = await createFixture()

    const latest = await rateRepository.findLatestForMaterials(
      [fixture.materialId],
      'BRL',
      new Date(),
    )

    expect(latest).toHaveLength(1)
    expect(latest[0]?.pricePerGram.toString()).toBe('200')
  })

  it('returns a 503 calculation when the rate is missing', async () => {
    const fixture = await createFixture()
    await prisma.metalRate.deleteMany()

    const response = await app.request('/api/v1/pricing/calculate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ productVariantId: fixture.variantId }),
    })
    const body = await jsonBody<ErrorBody>(response)

    expect(response.status).toBe(503)
    expect(body.error.code).toBe('SERVICE_UNAVAILABLE')
  })

  it('persists variant and image replacement in one update', async () => {
    const fixture = await createFixture()

    const response = await app.request(
      `/api/v1/products/${fixture.productId}`,
      requestInit('PATCH', {
        name: 'Platinum Ring Updated',
        images: [{ url: 'https://example.com/updated.jpg', sortOrder: 0 }],
        variants: [
          {
            name: '950 Size 17',
            materialId: fixture.materialId,
            purityId: fixture.purityId,
            availableSizes: ['17'],
            estimatedWeightGrams: '9',
          },
        ],
      }),
    )
    const body = await jsonBody<CreatedProductBody>(response)

    expect(response.status).toBe(200)
    expect(body.data.product.name).toBe('Platinum Ring Updated')
    expect(body.data.product.images).toHaveLength(1)
    expect(body.data.product.images[0]?.url).toBe('https://example.com/updated.jpg')
    expect(body.data.product.variants[0]?.name).toBe('950 Size 17')

    const persisted = await prisma.product.findUnique({
      where: { id: fixture.productId },
      include: { images: true, variants: true },
    })

    expect(persisted?.images).toHaveLength(1)
    expect(persisted?.variants).toHaveLength(1)
  })

  it('blocks deleting categories referenced by products', async () => {
    const fixture = await createFixture()

    const response = await app.request(
      `/api/v1/categories/${fixture.categoryId}`,
      requestInit('DELETE'),
    )

    expect(response.status).toBe(409)
    expect(await prisma.productCategory.count()).toBe(1)
  })

  it('archives products and hides them from public detail', async () => {
    const fixture = await createFixture()

    const archived = await app.request(
      `/api/v1/products/${fixture.productId}`,
      requestInit('DELETE'),
    )
    const publicDetail = await app.request(`/api/v1/products/${fixture.productId}`)
    const adminDetail = await app.request(
      `/api/v1/products/${fixture.productId}?includeArchived=true`,
      { headers: { cookie: managerCookie } },
    )

    expect(archived.status).toBe(200)
    expect(publicDetail.status).toBe(404)
    expect(adminDetail.status).toBe(200)
  })

  it('rejects a second active rule for the same scope', async () => {
    await createFixture()

    const response = await app.request(
      '/api/v1/pricing/rules',
      requestInit('POST', { name: 'Competing Global Rule' }),
    )

    expect(response.status).toBe(409)
  })

  it('serializes public prices and keeps internal fields in the database', async () => {
    const fixture = await createFixture()

    const response = await app.request(`/api/v1/products/${fixture.productId}`)
    const body = await jsonBody<PublicProductBody>(response)
    const persisted = await prisma.productVariant.findUnique({
      where: { id: fixture.variantId },
      include: { material: true, purity: true },
    })
    const globalRules = await prisma.pricingRule.count({
      where: { name: 'Global Pricing', isActive: true },
    })

    expect(body.data.product.variants[0]?.price?.amount).toBe('2688.00')
    expect(globalRules).toBe(1)
    expect(persisted?.material?.code).toBe('PLATINUM')
    expect(persisted?.purity?.factor.toString()).toBe('0.95')
  })
})
