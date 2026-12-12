import { createHmac } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../app.ts'
import { createAppDependencies } from '../container.ts'
import { env } from '../config/env.ts'
import { prisma, disconnectDatabase } from '../shared/database/prisma.ts'
import { hashPassword } from '../modules/auth/password.ts'
import { getSessionCookie } from '../test-utils/test-app.ts'

const deps = createAppDependencies()
const app = createApp(deps)
const webhookSecret = env.PAYMENT_WEBHOOK_SECRET ?? 'dev-mock-webhook-secret-change-me'

const PREFIX = 'phase8'
const OWNER_EMAIL = `${PREFIX}-owner@example.com`
const MANAGER_EMAIL = `${PREFIX}-manager@example.com`
const EMPLOYEE_EMAIL = `${PREFIX}-employee@example.com`
const CUSTOMER_EMAIL = `${PREFIX}-customer@example.com`
const OTHER_CUSTOMER_EMAIL = `${PREFIX}-customer-2@example.com`

interface ApiBody<T> {
  success: boolean
  data: T
  message: string
  error?: { code: string; message: string }
}

interface Fixture {
  materialId: string
  purityId: string
  productId: string
  variantId: string
  managerId: string
  employeeId: string
}

let fixture: Fixture
let ownerCookie = ''
let managerCookie = ''
let employeeCookie = ''
let customerCookie = ''
let otherCustomerCookie = ''

function requestInit(
  method: string,
  cookie?: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
): RequestInit {
  return {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...extraHeaders,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }
}

function signedWebhook(body: Record<string, unknown>): RequestInit {
  const raw = JSON.stringify(body)

  return {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-mock-signature': createHmac('sha256', webhookSecret).update(raw).digest('hex'),
    },
    body: raw,
  }
}

async function parseBody<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

async function login(email: string, password = 'Password123'): Promise<string> {
  const response = await app.request(
    '/api/v1/auth/login',
    requestInit('POST', undefined, { email, password }),
  )
  const token = getSessionCookie(response)

  if (!token) {
    throw new Error(`Login failed for ${email} with ${response.status}`)
  }

  return `${env.SESSION_COOKIE_NAME}=${token}`
}

async function cleanupBusiness() {
  await prisma.order.deleteMany()
  await prisma.quotation.deleteMany()
  await prisma.customOrderRequest.deleteMany()
  await prisma.customer.deleteMany()
}

async function cleanupAll() {
  await cleanupBusiness()
  await prisma.session.deleteMany()
  await prisma.user.deleteMany()
  await prisma.pricingRule.deleteMany()
  await prisma.metalRate.deleteMany()
  await prisma.product.deleteMany()
  await prisma.productCategory.deleteMany()
  await prisma.material.deleteMany()
}

beforeAll(async () => {
  await cleanupAll()

  const owner = await prisma.user.create({
    data: {
      name: 'Phase 8 Owner',
      email: OWNER_EMAIL,
      passwordHash: await hashPassword('Password123'),
      role: 'OWNER',
    },
  })
  const ownerSession = await deps.sessionService.create(owner.id)
  ownerCookie = `${env.SESSION_COOKIE_NAME}=${ownerSession.token}`

  const materialResponse = await app.request(
    '/api/v1/materials',
    requestInit('POST', ownerCookie, { code: 'E2EGOLD', name: 'E2E Gold' }),
  )
  const materialBody = await parseBody<
    ApiBody<{ material: { id: string } }>
  >(materialResponse)
  const materialId = materialBody.data.material.id

  const purityResponse = await app.request(
    `/api/v1/materials/${materialId}/purities`,
    requestInit('POST', ownerCookie, {
      code: '18K',
      name: '18 Karat Gold',
      factor: '0.7500',
    }),
  )
  const purityBody = await parseBody<ApiBody<{ purity: { id: string } }>>(
    purityResponse,
  )
  const purityId = purityBody.data.purity.id

  await app.request(
    '/api/v1/pricing/rates',
    requestInit('POST', ownerCookie, {
      materialId,
      pricePerGram: '100.00',
      currency: 'BRL',
      source: 'integration-test',
    }),
  )

  await app.request(
    '/api/v1/pricing/rules',
    requestInit('POST', ownerCookie, {
      name: 'Phase 8 Global Rule',
      materialLossAllowance: '0',
      laborCost: '100',
      additionalCosts: '0',
      marginPercentage: '0',
      manualAdjustment: '0',
      isActive: true,
    }),
  )

  const categoryResponse = await app.request(
    '/api/v1/categories',
    requestInit('POST', ownerCookie, {
      name: 'Phase 8 Rings',
      slug: 'phase8-rings',
      description: 'Phase 8 integration category',
    }),
  )
  const categoryBody = await parseBody<ApiBody<{ category: { id: string } }>>(
    categoryResponse,
  )
  const categoryId = categoryBody.data.category.id

  const productResponse = await app.request(
    '/api/v1/products',
    requestInit('POST', ownerCookie, {
      name: 'Phase 8 Gold Ring',
      description: 'End-to-end test product',
      categoryId,
      productType: 'MATERIAL_BASED',
      isPublished: true,
      estimatedProductionDays: 10,
      variants: [
        {
          name: '18K Gold Size 16',
          materialId,
          purityId,
          availableSizes: ['16'],
          estimatedWeightGrams: '10',
          isActive: true,
        },
      ],
    }),
  )
  const productBody = await parseBody<
    ApiBody<{ product: { id: string; variants: { id: string }[] } }>
  >(productResponse)
  const productId = productBody.data.product.id
  const variantId = productBody.data.product.variants[0]?.id

  if (!variantId) {
    throw new Error('Product variant missing')
  }

  const managerResponse = await app.request(
    '/api/v1/employees',
    requestInit('POST', ownerCookie, {
      name: 'Phase 8 Manager',
      email: MANAGER_EMAIL,
      password: 'Password123',
      role: 'MANAGER',
    }),
  )
  const managerBody = await parseBody<ApiBody<{ user: { id: string } }>>(
    managerResponse,
  )

  const employeeResponse = await app.request(
    '/api/v1/employees',
    requestInit('POST', ownerCookie, {
      name: 'Phase 8 Employee',
      email: EMPLOYEE_EMAIL,
      password: 'Password123',
      role: 'EMPLOYEE',
    }),
  )
  const employeeBody = await parseBody<ApiBody<{ user: { id: string } }>>(
    employeeResponse,
  )

  managerCookie = await login(MANAGER_EMAIL)
  employeeCookie = await login(EMPLOYEE_EMAIL)

  const customerResponse = await app.request(
    '/api/v1/auth/register',
    requestInit('POST', undefined, {
      name: 'Phase 8 Customer',
      email: CUSTOMER_EMAIL,
      password: 'Password123',
    }),
  )
  const customerToken = getSessionCookie(customerResponse)

  if (!customerToken) {
    throw new Error('Customer session cookie missing')
  }

  customerCookie = `${env.SESSION_COOKIE_NAME}=${customerToken}`

  const otherCustomerResponse = await app.request(
    '/api/v1/auth/register',
    requestInit('POST', undefined, {
      name: 'Phase 8 Other Customer',
      email: OTHER_CUSTOMER_EMAIL,
      password: 'Password123',
    }),
  )
  const otherToken = getSessionCookie(otherCustomerResponse)

  if (!otherToken) {
    throw new Error('Second customer session cookie missing')
  }

  otherCustomerCookie = `${env.SESSION_COOKIE_NAME}=${otherToken}`

  fixture = {
    materialId,
    purityId,
    productId,
    variantId,
    managerId: managerBody.data.user.id,
    employeeId: employeeBody.data.user.id,
  }
})

afterAll(async () => {
  await cleanupAll()
  await disconnectDatabase()
})

describe('phase 8 end-to-end flow', () => {
  it('serves storefront prices, confirms payment, produces and delivers an order', async () => {
    const storeResponse = await app.request(
      `/api/v1/store/products/${fixture.productId}`,
    )
    const storeBody = await parseBody<
      ApiBody<{
        product: {
          variants: {
            id: string
            price?: { currency: string; amount: string } | null
          }[]
        }
      }>
    >(storeResponse)

    expect(storeResponse.status).toBe(200)
    expect(storeBody.data.product.variants[0]?.price?.amount).toBe('850.00')

    const orderResponse = await app.request(
      '/api/v1/orders',
      requestInit('POST', customerCookie, {
        items: [{ variantId: fixture.variantId, quantity: 2, size: '16' }],
        delivery: { method: 'PICKUP' },
        paymentMethod: 'PIX',
      }),
    )
    const orderBody = await parseBody<
      ApiBody<{
        order: {
          id: string
          status: string
          total: string
          items: { snapshot?: unknown }[]
        }
      }>
    >(orderResponse)

    expect(orderResponse.status).toBe(201)
    expect(orderBody.data.order.total).toBe('1700.00')
    expect(orderBody.data.order.items[0]?.snapshot).toBeUndefined()

    const orderId = orderBody.data.order.id
    const payment = await prisma.payment.findFirstOrThrow({
      where: { orderId },
    })
    const event = {
      id: 'evt_phase8_success',
      type: 'PAYMENT_SUCCEEDED',
      data: {
        paymentId: payment.providerPaymentId,
        amount: '1700.0000',
        currency: 'BRL',
      },
    }

    const webhook = await app.request(
      '/api/v1/payments/webhook',
      signedWebhook(event),
    )
    const duplicate = await app.request(
      '/api/v1/payments/webhook',
      signedWebhook(event),
    )

    expect(webhook.status).toBe(200)
    expect(duplicate.status).toBe(200)

    const task = await prisma.productionTask.findFirstOrThrow({
      where: { orderItem: { orderId } },
    })

    const assigned = await app.request(
      `/api/v1/production/tasks/${task.id}/assign`,
      requestInit('POST', managerCookie, { employeeId: fixture.employeeId }),
    )
    const started = await app.request(
      `/api/v1/production/tasks/${task.id}/status`,
      requestInit('PATCH', employeeCookie, { status: 'IN_PROGRESS' }),
    )
    const submitted = await app.request(
      `/api/v1/production/tasks/${task.id}/status`,
      requestInit('PATCH', employeeCookie, { status: 'QUALITY_CHECK' }),
    )
    const completed = await app.request(
      `/api/v1/production/tasks/${task.id}/status`,
      requestInit('PATCH', managerCookie, {
        status: 'COMPLETED',
        note: 'Quality approved',
      }),
    )
    const delivered = await app.request(
      `/api/v1/dashboard/orders/${orderId}/status`,
      requestInit('PATCH', managerCookie, { status: 'DELIVERED' }),
    )

    expect(assigned.status).toBe(200)
    expect(started.status).toBe(200)
    expect(submitted.status).toBe(200)
    expect(completed.status).toBe(200)
    expect(delivered.status).toBe(200)

    const customerOrderResponse = await app.request(
      `/api/v1/orders/${orderId}`,
      requestInit('GET', customerCookie),
    )
    const customerOrder = await parseBody<
      ApiBody<{ order: { status: string; paymentStatus: string } }>
    >(customerOrderResponse)

    expect(customerOrder.data.order.status).toBe('DELIVERED')
    expect(customerOrder.data.order.paymentStatus).toBe('PAID')

    const otherCustomerOrder = await app.request(
      `/api/v1/orders/${orderId}`,
      requestInit('GET', otherCustomerCookie),
    )
    expect(otherCustomerOrder.status).toBe(404)
  })

  it('converts an accepted custom quotation into one order', async () => {
    const requestResponse = await app.request(
      '/api/v1/custom-requests',
      requestInit('POST', customerCookie, {
        jewelryType: 'Engagement ring',
        materialId: fixture.materialId,
        purityId: fixture.purityId,
        approximateWeightGrams: '8.5',
        size: '16',
        description: 'Custom gold ring with an oval sapphire.',
        customizationRequirements: 'Matte finish',
      }),
    )
    const requestBody = await parseBody<
      ApiBody<{ customRequest: { id: string; status: string } }>
    >(requestResponse)

    expect(requestResponse.status).toBe(201)
    expect(requestBody.data.customRequest.status).toBe('PENDING')

    const customRequestId = requestBody.data.customRequest.id

    const quotationResponse = await app.request(
      '/api/v1/quotations',
      requestInit('POST', managerCookie, {
        customRequestId,
        materialCost: '1000',
        laborCost: '100',
        additionalCosts: '50',
        discount: '50',
        manualAdjustment: '10',
        estimatedDeliveryDays: 15,
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        notes: 'Includes engraving',
      }),
    )
    const quotationBody = await parseBody<
      ApiBody<{ quotation: { id: string; status: string } }>
    >(quotationResponse)

    expect(quotationResponse.status).toBe(201)
    const quotationId = quotationBody.data.quotation.id

    const sent = await app.request(
      `/api/v1/quotations/${quotationId}/send`,
      requestInit('POST', managerCookie),
    )
    const accepted = await app.request(
      `/api/v1/quotations/${quotationId}/accept`,
      requestInit('POST', customerCookie),
    )

    expect(sent.status).toBe(200)
    expect(accepted.status).toBe(200)

    const conversionResponse = await app.request(
      '/api/v1/orders/from-quotation',
      requestInit('POST', customerCookie, {
        quotationId,
        delivery: { method: 'PICKUP' },
        paymentMethod: 'PAYMENT_ON_PICKUP',
      }),
    )
    const conversionBody = await parseBody<
      ApiBody<{ order: { id: string; status: string } }>
    >(conversionResponse)

    expect(conversionResponse.status).toBe(201)
    expect(conversionBody.data.order.status).toBe('PENDING_PAYMENT')

    const duplicateConversion = await app.request(
      '/api/v1/orders/from-quotation',
      requestInit('POST', customerCookie, {
        quotationId,
        delivery: { method: 'PICKUP' },
        paymentMethod: 'PAYMENT_ON_PICKUP',
      }),
    )
    expect(duplicateConversion.status).toBe(409)

    const otherCustomerRequest = await app.request(
      `/api/v1/custom-requests/${customRequestId}`,
      requestInit('GET', otherCustomerCookie),
    )
    expect(otherCustomerRequest.status).toBe(404)

    const otherCustomerQuotation = await app.request(
      `/api/v1/quotations/${quotationId}`,
      requestInit('GET', otherCustomerCookie),
    )
    expect(otherCustomerQuotation.status).toBe(404)
  })

  it('enforces authorization, origin and observability hardening', async () => {
    const employeeDashboard = await app.request(
      '/api/v1/dashboard/orders',
      requestInit('GET', employeeCookie),
    )
    expect(employeeDashboard.status).toBe(403)

    const customerMaterialWrite = await app.request(
      '/api/v1/materials',
      requestInit('POST', customerCookie, {
        code: 'NOPE',
        name: 'Not allowed',
      }),
    )
    expect(customerMaterialWrite.status).toBe(403)

    const crossOriginLogin = await app.request(
      '/api/v1/auth/login',
      requestInit(
        'POST',
        undefined,
        { email: OWNER_EMAIL, password: 'Password123' },
        { origin: 'https://evil.example' },
      ),
    )
    expect(crossOriginLogin.status).toBe(403)

    const health = await app.request('/api/v1/health/ready')
    const healthBody = await parseBody<
      ApiBody<{ ready: boolean; checks: { database: string; redis: string } }>
    >(health)

    expect(health.status).toBe(200)
    expect(healthBody.data.ready).toBe(true)
    expect(healthBody.data.checks.database).toBe('ok')

    const requestId = 'phase8-request-id'
    const liveness = await app.request('/api/v1/health', {
      headers: { 'x-request-id': requestId },
    })
    expect(liveness.headers.get('x-request-id')).toBe(requestId)
  })
})
