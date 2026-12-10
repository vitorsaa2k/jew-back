import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  createTestContext,
  seedAuthenticatedUser,
  TEST_PAYMENT_WEBHOOK_SECRET,
} from '../../test-utils/test-app.ts'
import type { InMemoryOrderRepository } from '../../test-utils/phase5-fakes.ts'

type TestContext = Awaited<ReturnType<typeof setup>>

interface OrderPayload {
  id: string
  orderNumber: string
  status: string
  paymentStatus: string
  subtotal: string
  total: string
  payment: {
    id: string
    method: string
    status: string
    instructions: unknown
  } | null
  items: {
    productName: string
    quantity: number
    unitPrice: string
    totalPrice: string
    snapshot?: unknown
  }[]
  statusHistory: unknown[]
  customer?: { id: string; email: string }
}

interface OrderBody {
  data: { order: OrderPayload }
}

interface OrderListBody {
  data: { items: OrderPayload[]; pagination: { total: number } }
}

interface ErrorBody {
  error: { code: string; message: string }
}

function requestInit(method: string, cookie?: string, body?: unknown): RequestInit {
  return {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(cookie ? { cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }
}

async function setup() {
  const context = createTestContext()
  const customerUser = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'customer@example.com',
    role: 'CUSTOMER',
  })
  const otherCustomerUser = await seedAuthenticatedUser(
    context.users,
    context.sessionService,
    {
      email: 'other@example.com',
      role: 'CUSTOMER',
    },
  )
  const manager = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'manager@example.com',
    role: 'MANAGER',
  })
  const employee = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'employee@example.com',
    role: 'EMPLOYEE',
  })
  const customer = await context.customerService.ensureForUser(customerUser.user)
  const gold = await context.materials.findByCode('GOLD')

  if (!gold) {
    throw new Error('Default GOLD material missing')
  }

  const purity = gold.purities.find((item) => item.code === '18K')

  if (!purity) {
    throw new Error('Default 18K purity missing')
  }

  await context.rates.create({
    materialId: gold.id,
    pricePerGram: '100',
    currency: 'BRL',
    source: 'test',
    recordedAt: new Date(Date.now() - 1_000),
  })
  await context.rules.create({
    name: 'Global',
    materialLossAllowance: '0',
    laborCost: '100',
    additionalCosts: '0',
    marginPercentage: '0',
    manualAdjustment: '0',
    isActive: true,
  })
  const product = await context.productService.create({
    name: 'Gold Ring',
    productType: 'MATERIAL_BASED',
    isPublished: true,
    images: [],
    variants: [
      {
        name: '18K Gold Size 16',
        materialId: gold.id,
        purityId: purity.id,
        availableSizes: ['16'],
        estimatedWeightGrams: '10',
        isActive: true,
      },
    ],
  })
  const variantId = product.variants[0]?.id

  if (!variantId) {
    throw new Error('Product variant missing')
  }

  return {
    ...context,
    customerUser,
    otherCustomerUser,
    manager,
    employee,
    customer,
    variantId,
  }
}

function orderBody(variantId: string, overrides: Record<string, unknown> = {}) {
  return {
    items: [{ variantId, quantity: 2, size: '16' }],
    delivery: { method: 'PICKUP' },
    paymentMethod: 'PIX',
    ...overrides,
  }
}

async function createOrder(
  context: TestContext,
  cookie: string,
  overrides: Record<string, unknown> = {},
) {
  const response = await context.app.request(
    '/api/v1/orders',
    requestInit('POST', cookie, orderBody(context.variantId, overrides)),
  )
  const body = (await response.json()) as OrderBody & ErrorBody

  return { response, body }
}

function paymentForOrder(context: TestContext, orderId: string) {
  const payment = context.payments.records.find((item) => item.orderId === orderId)

  if (!payment) {
    throw new Error(`Payment for order ${orderId} not found`)
  }

  return payment
}

function signedWebhook(
  body: Record<string, unknown>,
  secret = TEST_PAYMENT_WEBHOOK_SECRET,
): RequestInit {
  const raw = JSON.stringify(body)

  return {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-mock-signature': createHmac('sha256', secret).update(raw).digest('hex'),
    },
    body: raw,
  }
}

async function sendWebhook(
  context: TestContext,
  body: Record<string, unknown>,
  secret = TEST_PAYMENT_WEBHOOK_SECRET,
) {
  const response = await context.app.request(
    '/api/v1/payments/webhook',
    signedWebhook(body, secret),
  )
  const parsed = (await response.json()) as {
    data?: { result: { processed: boolean; duplicate: boolean; orderId: string } }
  } & ErrorBody

  return { response, body: parsed }
}

async function acceptQuotation(context: TestContext) {
  const customRequest = await context.customRequests.create({
    customerId: context.customer.id,
    jewelryType: 'Custom pendant',
    description: 'Custom pendant with a ruby',
  })
  const created = await context.app.request(
    '/api/v1/quotations',
    requestInit('POST', context.manager.cookie, {
      customRequestId: customRequest.id,
      materialCost: '1000',
      laborCost: '100',
      additionalCosts: '50',
      discount: '50',
      manualAdjustment: '10',
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    }),
  )
  const createdBody = (await created.json()) as { data: { quotation: { id: string } } }
  const quotationId = createdBody.data.quotation.id

  await context.app.request(
    `/api/v1/quotations/${quotationId}/send`,
    requestInit('POST', context.manager.cookie),
  )
  await context.app.request(
    `/api/v1/quotations/${quotationId}/accept`,
    requestInit('POST', context.customerUser.cookie),
  )

  return quotationId
}

describe('order routes', () => {
  it('creates a customer order from the server-side price and initializes payment', async () => {
    const context = await setup()

    const { response, body } = await createOrder(context, context.customerUser.cookie)

    expect(response.status).toBe(201)
    expect(body.data.order.orderNumber).toMatch(/^ORD-\d{8}-[A-F0-9]{8}$/)
    expect(body.data.order.status).toBe('PENDING_PAYMENT')
    expect(body.data.order.paymentStatus).toBe('PENDING')
    expect(body.data.order.total).toBe('1700.00')
    expect(body.data.order.items[0]?.unitPrice).toBe('850.00')
    expect(body.data.order.items[0]?.snapshot).toBeUndefined()
    expect(body.data.order.payment?.method).toBe('PIX')
    expect(body.data.order.payment?.instructions).toBeTruthy()
    expect(paymentForOrder(context, body.data.order.id).providerPaymentId).toBeTruthy()
  })

  it('notifies staff about new orders and customers about confirmed payments', async () => {
    const context = await setup()
    const created = await createOrder(context, context.customerUser.cookie)
    const payment = paymentForOrder(context, created.body.data.order.id)

    const newOrder = context.notifications.records.find(
      (notification) => notification.type === 'NEW_ORDER',
    )

    expect(newOrder?.userId).toBe(context.manager.user.id)
    expect(newOrder?.deliveries[0]).toMatchObject({
      channel: 'EMAIL',
      status: 'PENDING',
    })

    await sendWebhook(context, {
      id: 'evt_notification_1',
      type: 'PAYMENT_SUCCEEDED',
      data: {
        paymentId: payment.providerPaymentId,
        amount: '1700.0000',
        currency: 'BRL',
      },
    })

    const paymentNotification = context.notifications.records.find(
      (notification) => notification.type === 'PAYMENT_CONFIRMED',
    )

    expect(paymentNotification?.userId).toBe(context.customerUser.user.id)
    expect(paymentNotification?.deliveries[0]?.channel).toBe('EMAIL')
  })

  it('stores internal pricing snapshots visible to managers only', async () => {
    const context = await setup()
    const created = await createOrder(context, context.customerUser.cookie)

    const response = await context.app.request(
      `/api/v1/dashboard/orders/${created.body.data.order.id}`,
      requestInit('GET', context.manager.cookie),
    )
    const body = (await response.json()) as {
      data: {
        order: {
          items: {
            snapshot: {
              source: string
              materialCode: string
              weightGrams: string
              pricingRuleVersion: number
            }
          }[]
        }
      }
    }

    expect(response.status).toBe(200)
    expect(body.data.order.items[0]?.snapshot.source).toBe('MATERIAL_BASED')
    expect(body.data.order.items[0]?.snapshot.materialCode).toBe('GOLD')
    expect(body.data.order.items[0]?.snapshot.weightGrams).toBe('10.0000')
    expect(body.data.order.items[0]?.snapshot.pricingRuleVersion).toBe(1)
  })

  it('blocks direct order creation by managers and employees', async () => {
    const context = await setup()

    const managerResponse = await createOrder(context, context.manager.cookie)
    const employeeResponse = await createOrder(context, context.employee.cookie)

    expect(managerResponse.response.status).toBe(403)
    expect(employeeResponse.response.status).toBe(403)
  })

  it('keeps customer orders isolated', async () => {
    const context = await setup()
    const created = await createOrder(context, context.customerUser.cookie)

    const response = await context.app.request(
      `/api/v1/orders/${created.body.data.order.id}`,
      requestInit('GET', context.otherCustomerUser.cookie),
    )

    expect(response.status).toBe(404)
  })

  it('lists all orders for managers and only own orders for customers', async () => {
    const context = await setup()
    await createOrder(context, context.customerUser.cookie)
    await createOrder(context, context.otherCustomerUser.cookie)

    const managerResponse = await context.app.request(
      '/api/v1/dashboard/orders',
      requestInit('GET', context.manager.cookie),
    )
    const managerBody = (await managerResponse.json()) as OrderListBody
    const customerResponse = await context.app.request(
      '/api/v1/orders',
      requestInit('GET', context.customerUser.cookie),
    )
    const customerBody = (await customerResponse.json()) as OrderListBody

    expect(managerResponse.status).toBe(200)
    expect(managerBody.data.pagination.total).toBe(2)
    expect(managerBody.data.items[0]?.customer).toBeDefined()
    expect(customerResponse.status).toBe(200)
    expect(customerBody.data.pagination.total).toBe(1)
    expect(customerBody.data.items[0]?.customer).toBeUndefined()
  })

  it('confirms paid orders through the signed webhook and is idempotent', async () => {
    const context = await setup()
    const created = await createOrder(context, context.customerUser.cookie)
    const payment = paymentForOrder(context, created.body.data.order.id)
    const event = {
      id: 'evt_success_1',
      type: 'PAYMENT_SUCCEEDED',
      data: {
        paymentId: payment.providerPaymentId,
        amount: '1700.0000',
        currency: 'BRL',
      },
    }

    const first = await sendWebhook(context, event)
    const second = await sendWebhook(context, event)
    const orderResponse = await context.app.request(
      `/api/v1/orders/${created.body.data.order.id}`,
      requestInit('GET', context.customerUser.cookie),
    )
    const orderBody = (await orderResponse.json()) as OrderBody

    expect(first.response.status).toBe(200)
    expect(first.body.data?.result.processed).toBe(true)
    expect(first.body.data?.result.duplicate).toBe(false)
    expect(second.response.status).toBe(200)
    expect(second.body.data?.result.processed).toBe(false)
    expect(second.body.data?.result.duplicate).toBe(true)
    expect(orderBody.data.order.status).toBe('CONFIRMED')
    expect(orderBody.data.order.paymentStatus).toBe('PAID')
    expect(orderBody.data.order.payment?.status).toBe('PAID')
  })

  it('treats repeated events as duplicates even after a later state change', async () => {
    const context = await setup()
    const created = await createOrder(context, context.customerUser.cookie)
    const payment = paymentForOrder(context, created.body.data.order.id)
    const succeeded = {
      id: 'evt_replay_success',
      type: 'PAYMENT_SUCCEEDED',
      data: { paymentId: payment.providerPaymentId },
    }

    await sendWebhook(context, succeeded)
    await sendWebhook(context, {
      id: 'evt_refund',
      type: 'PAYMENT_REFUNDED',
      data: { paymentId: payment.providerPaymentId },
    })
    const replay = await sendWebhook(context, succeeded)

    expect(replay.response.status).toBe(200)
    expect(replay.body.data?.result.processed).toBe(false)
    expect(replay.body.data?.result.duplicate).toBe(true)
    expect(context.payments.records[0]?.status).toBe('REFUNDED')
  })

  it('rejects webhook requests with an invalid signature or amount', async () => {
    const context = await setup()
    const created = await createOrder(context, context.customerUser.cookie)
    const payment = paymentForOrder(context, created.body.data.order.id)
    const payload = {
      id: 'evt_invalid',
      type: 'PAYMENT_SUCCEEDED',
      data: { paymentId: payment.providerPaymentId },
    }

    const unsigned = await context.app.request('/api/v1/payments/webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const wrongSignature = await sendWebhook(context, payload, 'wrong-secret')
    const wrongAmount = await sendWebhook(context, {
      ...payload,
      id: 'evt_wrong_amount',
      data: { paymentId: payment.providerPaymentId, amount: '1.00' },
    })

    expect(unsigned.status).toBe(401)
    expect(wrongSignature.response.status).toBe(401)
    expect(wrongAmount.response.status).toBe(400)
  })

  it('enforces order transition rules and payment before confirmation', async () => {
    const context = await setup()
    const created = await createOrder(context, context.customerUser.cookie)

    const skip = await context.app.request(
      `/api/v1/dashboard/orders/${created.body.data.order.id}/status`,
      requestInit('PATCH', context.manager.cookie, { status: 'READY' }),
    )
    const unpaidConfirm = await context.app.request(
      `/api/v1/dashboard/orders/${created.body.data.order.id}/status`,
      requestInit('PATCH', context.manager.cookie, { status: 'CONFIRMED' }),
    )
    const payment = paymentForOrder(context, created.body.data.order.id)

    await sendWebhook(context, {
      id: 'evt_transition',
      type: 'PAYMENT_SUCCEEDED',
      data: { paymentId: payment.providerPaymentId },
    })

    const production = await context.app.request(
      `/api/v1/dashboard/orders/${created.body.data.order.id}/status`,
      requestInit('PATCH', context.manager.cookie, {
        status: 'IN_PRODUCTION',
      }),
    )

    expect(skip.status).toBe(409)
    expect(unpaidConfirm.status).toBe(409)
    expect(production.status).toBe(200)
  })

  it('confirms pickup payments manually and rejects non-pickup payments', async () => {
    const context = await setup()
    const pickup = await createOrder(context, context.customerUser.cookie, {
      paymentMethod: 'PAYMENT_ON_PICKUP',
    })
    const pickupPayment = paymentForOrder(context, pickup.body.data.order.id)

    const forbidden = await context.app.request(
      `/api/v1/dashboard/payments/${pickupPayment.id}/confirm`,
      requestInit('POST', context.customerUser.cookie, {}),
    )
    const confirmed = await context.app.request(
      `/api/v1/dashboard/payments/${pickupPayment.id}/confirm`,
      requestInit('POST', context.manager.cookie, { reason: 'Paid at counter' }),
    )
    const confirmedBody = (await confirmed.json()) as {
      data: { order: OrderPayload; payment: { status: string } }
    }

    expect(forbidden.status).toBe(403)
    expect(confirmed.status).toBe(200)
    expect(confirmedBody.data.payment.status).toBe('PAID')
    expect(confirmedBody.data.order.status).toBe('CONFIRMED')

    const pix = await createOrder(context, context.customerUser.cookie)
    const pixPayment = paymentForOrder(context, pix.body.data.order.id)
    const rejected = await context.app.request(
      `/api/v1/dashboard/payments/${pixPayment.id}/confirm`,
      requestInit('POST', context.manager.cookie, {}),
    )

    expect(rejected.status).toBe(409)
  })

  it('converts an accepted quotation once and snapshots its agreed price', async () => {
    const context = await setup()
    const quotationId = await acceptQuotation(context)
    const body = {
      quotationId,
      delivery: { method: 'PICKUP' },
      paymentMethod: 'PIX',
    }

    const response = await context.app.request(
      '/api/v1/orders/from-quotation',
      requestInit('POST', context.customerUser.cookie, body),
    )
    const parsed = (await response.json()) as OrderBody
    const duplicate = await context.app.request(
      '/api/v1/orders/from-quotation',
      requestInit('POST', context.customerUser.cookie, body),
    )
    const adminResponse = await context.app.request(
      `/api/v1/dashboard/orders/${parsed.data.order.id}`,
      requestInit('GET', context.manager.cookie),
    )
    const adminBody = (await adminResponse.json()) as {
      data: { order: { items: { snapshot: { source: string; finalPrice: string } }[] } }
    }

    expect(response.status).toBe(201)
    expect(parsed.data.order.total).toBe('1110.00')
    expect(parsed.data.order.items[0]?.productName).toBe('Custom pendant')
    expect(adminBody.data.order.items[0]?.snapshot.source).toBe('QUOTATION')
    expect(adminBody.data.order.items[0]?.snapshot.finalPrice).toBe('1110.0000')
    expect(duplicate.status).toBe(409)
  })
})

describe('InMemoryOrderRepository', () => {
  it('rejects duplicate order numbers', async () => {
    const context = createTestContext()
    const customer = await context.customers.create({
      name: 'Test Customer',
      email: 'customer@example.com',
    })

    const repository: InMemoryOrderRepository = context.orders
    const base = {
      orderNumber: 'ORD-20261203-AAAAAAAA',
      customerId: customer.id,
      status: 'PENDING_PAYMENT' as const,
      paymentStatus: 'PENDING' as const,
      currency: 'BRL',
      subtotal: '10',
      total: '10',
      deliveryMethod: 'PICKUP' as const,
      items: [],
      payment: {
        method: 'PIX' as const,
        status: 'PENDING' as const,
        amount: '10',
        currency: 'BRL',
        provider: 'mock',
      },
      history: {
        toStatus: 'PENDING_PAYMENT' as const,
        toPaymentStatus: 'PENDING' as const,
        source: 'ORDER_CREATED' as const,
      },
    }

    await repository.create(base)

    await expect(repository.create(base)).rejects.toThrow('already exists')
  })
})
