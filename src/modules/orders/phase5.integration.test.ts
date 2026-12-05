import { createHmac } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { createAppDependencies } from '../../container.ts'
import { env } from '../../config/env.ts'
import { prisma, disconnectDatabase } from '../../shared/database/prisma.ts'
import { hashPassword } from '../auth/password.ts'
import { getSessionCookie } from '../../test-utils/test-app.ts'

const deps = createAppDependencies()
const app = createApp(deps)
const webhookSecret = env.PAYMENT_WEBHOOK_SECRET ?? 'dev-mock-webhook-secret-change-me'

interface Fixture {
  variantId: string
}

interface OrderBody {
  data: {
    order: {
      id: string
      status: string
      paymentStatus: string
      total: string
      payment: { id: string } | null
    }
  }
}

interface WebhookBody {
  data: { result: { processed: boolean; duplicate: boolean; orderId: string } }
}

let fixture: Fixture
let customerCookie = ''
let managerCookie = ''

function requestInit(method: string, cookie: string, body?: unknown): RequestInit {
  return {
    method,
    headers: {
      cookie,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }
}

async function cleanupBusiness() {
  await prisma.order.deleteMany()
  await prisma.quotation.deleteMany()
  await prisma.customOrderRequest.deleteMany()
  await prisma.customer.deleteMany()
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

beforeAll(async () => {
  await cleanupBusiness()
  await prisma.session.deleteMany()
  await prisma.user.deleteMany()
  await prisma.pricingRule.deleteMany()
  await prisma.metalRate.deleteMany()
  await prisma.product.deleteMany()
  await prisma.productCategory.deleteMany()
  await prisma.material.deleteMany()

  const gold = await prisma.material.create({
    data: {
      code: 'GOLD',
      name: 'Gold',
      purities: {
        create: {
          code: '18K',
          name: '18 Karat Gold',
          factor: '0.7500',
        },
      },
    },
    include: { purities: true },
  })
  const purity = gold.purities[0]

  if (!purity) {
    throw new Error('Purity missing')
  }

  await prisma.metalRate.create({
    data: {
      materialId: gold.id,
      pricePerGram: '100.0000',
      currency: 'BRL',
      source: 'integration-test',
      recordedAt: new Date(Date.now() - 1_000),
    },
  })
  const rule = await prisma.pricingRule.create({
    data: {
      name: 'Global',
      materialLossAllowance: '0',
      laborCost: '100',
      additionalCosts: '0',
      marginPercentage: '0',
      manualAdjustment: '0',
      isActive: true,
    },
  })
  const product = await prisma.product.create({
    data: {
      name: 'Gold Ring',
      productType: 'MATERIAL_BASED',
      isPublished: true,
      variants: {
        create: {
          name: '18K Gold Size 16',
          materialId: gold.id,
          purityId: purity.id,
          availableSizes: ['16'],
          estimatedWeightGrams: '10.0000',
          pricingRuleId: rule.id,
          isActive: true,
        },
      },
    },
    include: { variants: true },
  })
  const variant = product.variants[0]

  if (!variant) {
    throw new Error('Variant missing')
  }

  fixture = { variantId: variant.id }

  const manager = await prisma.user.create({
    data: {
      name: 'Manager Phase 5',
      email: 'manager-phase5@example.com',
      passwordHash: await hashPassword('Password123'),
      role: 'MANAGER',
    },
  })
  const managerSession = await deps.sessionService.create(manager.id)
  managerCookie = `${env.SESSION_COOKIE_NAME}=${managerSession.token}`

  const registerResponse = await app.request('/api/v1/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Customer Phase 5',
      email: 'customer-phase5@example.com',
      password: 'Password123',
    }),
  })
  const token = getSessionCookie(registerResponse)

  if (!token) {
    throw new Error('Customer session cookie missing')
  }

  customerCookie = `${env.SESSION_COOKIE_NAME}=${token}`
})

afterAll(async () => {
  await cleanupBusiness()
  await prisma.session.deleteMany()
  await prisma.user.deleteMany()
  await prisma.pricingRule.deleteMany()
  await prisma.metalRate.deleteMany()
  await prisma.product.deleteMany()
  await prisma.productCategory.deleteMany()
  await prisma.material.deleteMany()
  await disconnectDatabase()
})

describe('phase 5 database integration', () => {
  it('persists orders, snapshots, webhook events and status transitions', async () => {
    const response = await app.request(
      '/api/v1/orders',
      requestInit('POST', customerCookie, {
        items: [{ variantId: fixture.variantId, quantity: 2, size: '16' }],
        delivery: { method: 'PICKUP' },
        paymentMethod: 'PIX',
      }),
    )
    const body = (await response.json()) as OrderBody

    expect(response.status).toBe(201)
    expect(body.data.order.total).toBe('1700.00')

    const persisted = await prisma.order.findUniqueOrThrow({
      where: { id: body.data.order.id },
      include: {
        items: { include: { snapshot: true } },
        payments: { include: { events: true } },
      },
    })
    const snapshot = persisted.items[0]?.snapshot
    const payment = persisted.payments[0]

    expect(snapshot?.source).toBe('MATERIAL_BASED')
    expect(snapshot?.materialCode).toBe('GOLD')
    expect(snapshot?.weightGrams?.toString()).toBe('10')
    expect(snapshot?.pricingRuleVersion).toBe(1)
    expect(payment?.providerPaymentId).toBeTruthy()
    expect(payment?.events[0]?.type).toBe('PAYMENT_CREATED')

    const event = {
      id: 'evt_integration_success',
      type: 'PAYMENT_SUCCEEDED',
      data: {
        paymentId: payment?.providerPaymentId,
        amount: '1700.0000',
        currency: 'BRL',
      },
    }
    const webhook = await app.request('/api/v1/payments/webhook', signedWebhook(event))
    const webhookBody = (await webhook.json()) as WebhookBody
    const duplicate = await app.request('/api/v1/payments/webhook', signedWebhook(event))
    const duplicateBody = (await duplicate.json()) as WebhookBody

    expect(webhook.status).toBe(200)
    expect(webhookBody.data.result.processed).toBe(true)
    expect(duplicate.status).toBe(200)
    expect(duplicateBody.data.result.duplicate).toBe(true)

    const paid = await prisma.order.findUniqueOrThrow({
      where: { id: persisted.id },
      include: { payments: true, statusHistory: true },
    })

    expect(paid.status).toBe('CONFIRMED')
    expect(paid.paymentStatus).toBe('PAID')
    expect(paid.payments[0]?.status).toBe('PAID')
    expect(
      await prisma.paymentEvent.count({
        where: { providerEventId: event.id },
      }),
    ).toBe(1)

    const production = await app.request(
      `/api/v1/dashboard/orders/${persisted.id}/status`,
      requestInit('PATCH', managerCookie, { status: 'IN_PRODUCTION' }),
    )

    expect(production.status).toBe(200)

    const updated = await prisma.order.findUniqueOrThrow({
      where: { id: persisted.id },
    })

    expect(updated.status).toBe('IN_PRODUCTION')
  })

  it('enforces database amount and quantity constraints', async () => {
    const response = await app.request(
      '/api/v1/orders',
      requestInit('POST', customerCookie, {
        items: [{ variantId: fixture.variantId, quantity: 1 }],
        delivery: { method: 'PICKUP' },
        paymentMethod: 'PAYMENT_ON_PICKUP',
      }),
    )
    const body = (await response.json()) as OrderBody
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: body.data.order.id },
      include: { items: true },
    })

    await expect(
      prisma.payment.create({
        data: {
          orderId: order.id,
          method: 'PIX',
          status: 'PENDING',
          amount: '0.0000',
          currency: 'BRL',
          provider: 'mock',
        },
      }),
    ).rejects.toThrow()

    await expect(
      prisma.orderItem.update({
        where: { id: order.items[0]!.id },
        data: { quantity: 0 },
      }),
    ).rejects.toThrow()

    await expect(
      prisma.order.update({
        where: { id: order.id },
        data: { total: '-1.0000' },
      }),
    ).rejects.toThrow()
  })
})
