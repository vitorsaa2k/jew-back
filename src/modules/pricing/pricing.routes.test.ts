import { describe, expect, it } from 'vitest'
import { createTestContext, seedAuthenticatedUser } from '../../test-utils/test-app.ts'

type TestContext = ReturnType<typeof createTestContext>
type TestApp = TestContext['app']

interface RateBody {
  id: string
  materialId: string
  pricePerGram: string
  currency: string
  source: string
}

interface RuleBody {
  id: string
  name: string
  scope: string
  isActive: boolean
  marginPercentage: string
}

interface CalculationBody {
  data: {
    calculation: {
      productId: string
      variantId: string
      quantity: number
      currency: string
      priceSource: string | null
      unitPrice: string | null
      totalPrice: string | null
      priceOnRequest: boolean
      breakdown?: Record<string, string> | null
      rateId?: string | null
      pricingRuleId?: string | null
    }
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

  return { ...context, manager, employee }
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

async function recordRate(app: TestApp, cookie: string | undefined, body: unknown) {
  const response = await app.request('/api/v1/pricing/rates', requestInit('POST', cookie, body))
  const parsed = (await response.json()) as { data: { rate: RateBody } } & ErrorBody

  return { response, body: parsed }
}

async function createRule(app: TestApp, cookie: string | undefined, body: unknown) {
  const response = await app.request('/api/v1/pricing/rules', requestInit('POST', cookie, body))
  const parsed = (await response.json()) as { data: { rule: RuleBody } } & ErrorBody

  return { response, body: parsed }
}

async function calculate(app: TestApp, cookie: string | undefined, body: unknown) {
  const response = await app.request(
    '/api/v1/pricing/calculate',
    requestInit('POST', cookie, body),
  )
  const parsed = (await response.json()) as CalculationBody & ErrorBody

  return { response, body: parsed }
}

async function getGold(context: TestContext) {
  const gold = await context.materials.findByCode('GOLD')

  return {
    material: gold!,
    purity: gold!.purities.find((purity) => purity.code === '18K')!,
  }
}

async function createFixedProduct(context: Pick<TestContext, 'productService'>) {
  return context.productService.create({
    name: 'Classic Band',
    productType: 'FIXED_PRICE',
    isPublished: true,
    images: [],
    variants: [
      {
        name: 'Size 16',
        availableSizes: ['16'],
        fixedPrice: '199.90',
        isActive: true,
      },
    ],
  })
}

async function createMaterialProduct(context: TestContext, isPublished = true) {
  const gold = await getGold(context)

  return context.productService.create({
    name: 'Gold Ring',
    productType: 'MATERIAL_BASED',
    isPublished,
    images: [],
    variants: [
      {
        name: '18K Gold Size 16',
        materialId: gold.material.id,
        purityId: gold.purity.id,
        availableSizes: ['16'],
        estimatedWeightGrams: '10',
        isActive: true,
      },
    ],
  })
}

describe('pricing routes', () => {
  it('requires authentication for rate and rule management', async () => {
    const { app } = await setup()

    const rates = await app.request('/api/v1/pricing/rates')
    const rules = await app.request('/api/v1/pricing/rules')
    const create = await app.request(
      '/api/v1/pricing/rules',
      requestInit('POST', undefined, { name: 'Global' }),
    )

    expect(rates.status).toBe(401)
    expect(rules.status).toBe(401)
    expect(create.status).toBe(401)
  })

  it('blocks employees from pricing management', async () => {
    const { app, employee } = await setup()

    const response = await app.request('/api/v1/pricing/rules', {
      headers: { cookie: employee.cookie },
    })

    expect(response.status).toBe(403)
  })

  it('records and lists metal rates', async () => {
    const { app, manager, materials } = await setup()
    const gold = await materials.findByCode('GOLD')

    const created = await recordRate(app, manager.cookie, {
      materialId: gold!.id,
      pricePerGram: '412.3456',
      source: 'lbma',
    })
    const listed = await app.request(`/api/v1/pricing/rates?materialId=${gold!.id}`, {
      headers: { cookie: manager.cookie },
    })
    const listBody = (await listed.json()) as {
      data: {
        items: RateBody[]
        pagination: { total: number }
      }
    }

    expect(created.response.status).toBe(201)
    expect(created.body.data.rate.pricePerGram).toBe('412.3456')
    expect(created.body.data.rate.currency).toBe('BRL')
    expect(listed.status).toBe(200)
    expect(listBody.data.pagination.total).toBe(1)
    expect(listBody.data.items[0]?.materialId).toBe(gold!.id)
  })

  it('rejects invalid rates and unknown materials', async () => {
    const { app, manager } = await setup()

    const invalid = await recordRate(app, manager.cookie, {
      materialId: '00000000-0000-4000-8000-000000000000',
      pricePerGram: '0',
    })

    expect(invalid.response.status).toBe(400)
  })

  it('requires the pricing rule target to avoid dual scope', async () => {
    const { app, manager } = await setup()

    const response = await createRule(app, manager.cookie, {
      name: 'Dual Scope',
      productId: '00000000-0000-4000-8000-000000000000',
      categoryId: '00000000-0000-4000-8000-000000000001',
    })

    expect(response.response.status).toBe(400)
  })

  it('enforces one active rule per scope', async () => {
    const { app, manager } = await setup()

    const first = await createRule(app, manager.cookie, { name: 'Global A' })
    const duplicate = await createRule(app, manager.cookie, { name: 'Global B' })
    const inactive = await createRule(app, manager.cookie, {
      name: 'Global C',
      isActive: false,
    })
    const activation = await app.request(
      `/api/v1/pricing/rules/${inactive.body.data.rule.id}`,
      requestInit('PATCH', manager.cookie, { isActive: true }),
    )

    expect(first.response.status).toBe(201)
    expect(first.body.data.rule.scope).toBe('GLOBAL')
    expect(duplicate.response.status).toBe(409)
    expect(inactive.response.status).toBe(201)
    expect(activation.status).toBe(409)
  })

  it('returns public fixed prices without internal breakdowns', async () => {
    const context = await setup()
    const product = await createFixedProduct(context)

    const publicResult = await calculate(context.app, undefined, {
      productVariantId: product.variants[0]!.id,
      quantity: 2,
    })

    expect(publicResult.response.status).toBe(200)
    expect(publicResult.body.data.calculation.unitPrice).toBe('199.90')
    expect(publicResult.body.data.calculation.totalPrice).toBe('399.80')
    expect(publicResult.body.data.calculation.priceSource).toBe('FIXED_PRICE')
    expect(publicResult.body.data.calculation.breakdown).toBeUndefined()
  })

  it('returns staff calculation breakdowns to managers', async () => {
    const context = await setup()
    const product = await createFixedProduct(context)

    const result = await calculate(context.app, context.manager.cookie, {
      productVariantId: product.variants[0]!.id,
    })

    expect(result.response.status).toBe(200)
    expect(result.body.data.calculation.breakdown).toBeDefined()
    expect(result.body.data.calculation.breakdown?.unitPrice).toBe('199.90')
  })

  it('returns price-on-request for custom orders without fixed prices', async () => {
    const { app, productService } = await setup()
    const product = await productService.create({
      name: 'Custom Pendant',
      productType: 'CUSTOM_ORDER',
      isPublished: true,
      images: [],
      variants: [{ name: 'Default', availableSizes: [], isActive: true }],
    })

    const result = await calculate(app, undefined, {
      productVariantId: product.variants[0]!.id,
    })

    expect(result.response.status).toBe(200)
    expect(result.body.data.calculation.priceOnRequest).toBe(true)
    expect(result.body.data.calculation.unitPrice).toBeNull()
  })

  it('returns 503 when a material price has no rate', async () => {
    const context = await setup()
    const product = await createMaterialProduct(context)

    const result = await calculate(context.app, undefined, {
      productVariantId: product.variants[0]!.id,
    })

    expect(result.response.status).toBe(503)
    expect(result.body.error.code).toBe('SERVICE_UNAVAILABLE')
  })

  it('calculates material prices with rate and global rule', async () => {
    const context = await setup()
    const { app, manager, materials } = context
    const product = await createMaterialProduct(context)
    const gold = await materials.findByCode('GOLD')

    await recordRate(app, manager.cookie, {
      materialId: gold!.id,
      pricePerGram: '400',
    })
    await createRule(app, manager.cookie, {
      name: 'Global Pricing',
      materialLossAllowance: '0.05',
      laborCost: '50',
      additionalCosts: '10',
      marginPercentage: '0.2',
      manualAdjustment: '5',
    })

    const result = await calculate(app, undefined, {
      productVariantId: product.variants[0]!.id,
    })
    const adminResult = await calculate(app, manager.cookie, {
      productVariantId: product.variants[0]!.id,
    })

    expect(result.response.status).toBe(200)
    expect(result.body.data.calculation.unitPrice).toBe('3857.00')
    expect(result.body.data.calculation.priceSource).toBe('MATERIAL_BASED')
    expect(result.body.data.calculation.breakdown).toBeUndefined()
    expect(adminResult.body.data.calculation.breakdown?.metalCost).toBe('3150.0000')
    expect(adminResult.body.data.calculation.rateId).toBeTruthy()
    expect(adminResult.body.data.calculation.pricingRuleId).toBeTruthy()
  })

  it('hides unpublished variants from public calculation', async () => {
    const context = await setup()
    const product = await createMaterialProduct(context, false)

    const publicResult = await calculate(context.app, undefined, {
      productVariantId: product.variants[0]!.id,
    })
    const adminResult = await calculate(context.app, context.manager.cookie, {
      productVariantId: product.variants[0]!.id,
    })

    expect(publicResult.response.status).toBe(404)
    expect(adminResult.response.status).toBe(503)
  })

  it('returns 404 for unknown variants', async () => {
    const { app } = await setup()

    const result = await calculate(app, undefined, {
      productVariantId: '00000000-0000-4000-8000-000000000000',
    })

    expect(result.response.status).toBe(404)
  })
})
