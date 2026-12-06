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
  data: { order: { id: string; status: string; total: string } }
}

let fixture: Fixture
let customerCookie = ''
let managerCookie = ''
let employeeCookie = ''
let employeeId = ''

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

async function cleanupBusiness() {
  await prisma.order.deleteMany()
  await prisma.quotation.deleteMany()
  await prisma.customOrderRequest.deleteMany()
  await prisma.customer.deleteMany()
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
      name: 'Manager Phase 6',
      email: 'manager-phase6@example.com',
      passwordHash: await hashPassword('Password123'),
      role: 'MANAGER',
    },
  })
  const managerSession = await deps.sessionService.create(manager.id)
  managerCookie = `${env.SESSION_COOKIE_NAME}=${managerSession.token}`

  const employee = await prisma.user.create({
    data: {
      name: 'Employee Phase 6',
      email: 'employee-phase6@example.com',
      passwordHash: await hashPassword('Password123'),
      role: 'EMPLOYEE',
    },
  })
  employeeId = employee.id
  const employeeSession = await deps.sessionService.create(employee.id)
  employeeCookie = `${env.SESSION_COOKIE_NAME}=${employeeSession.token}`

  const registerResponse = await app.request('/api/v1/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Customer Phase 6',
      email: 'customer-phase6@example.com',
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

describe('phase 6 database integration', () => {
  it('persists production tasks, history and order progress', async () => {
    const created = await app.request(
      '/api/v1/orders',
      requestInit('POST', customerCookie, {
        items: [{ variantId: fixture.variantId, quantity: 2, size: '16' }],
        delivery: { method: 'PICKUP' },
        paymentMethod: 'PIX',
      }),
    )
    const orderBody = (await created.json()) as OrderBody
    const orderId = orderBody.data.order.id
    const payment = await prisma.payment.findFirstOrThrow({ where: { orderId } })
    const event = {
      id: 'evt_phase6_success',
      type: 'PAYMENT_SUCCEEDED',
      data: {
        paymentId: payment.providerPaymentId,
        amount: '1700.0000',
        currency: 'BRL',
      },
    }

    const webhook = await app.request('/api/v1/payments/webhook', signedWebhook(event))
    const duplicate = await app.request('/api/v1/payments/webhook', signedWebhook(event))

    expect(created.status).toBe(201)
    expect(webhook.status).toBe(200)
    expect(duplicate.status).toBe(200)
    expect(await prisma.productionTask.count({ where: { orderItem: { orderId } } })).toBe(1)

    const task = await prisma.productionTask.findFirstOrThrow({
      where: { orderItem: { orderId } },
      include: { activities: true, orderItem: true },
    })

    expect(task.status).toBe('WAITING')
    expect(task.estimatedWeightGrams?.toString()).toBe('20')
    expect(task.materialCode).toBe('GOLD')
    expect(task.activities[0]?.type).toBe('TASK_CREATED')

    const assigned = await app.request(
      `/api/v1/production/tasks/${task.id}/assign`,
      requestInit('POST', managerCookie, { employeeId }),
    )

    expect(assigned.status).toBe(200)
    expect(
      (await prisma.productionActivity.count({
        where: { taskId: task.id, type: 'ASSIGNED' },
      })),
    ).toBe(1)

    const started = await app.request(
      `/api/v1/production/tasks/${task.id}/status`,
      requestInit('PATCH', employeeCookie, { status: 'IN_PROGRESS' }),
    )
    const orderInProduction = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    })

    expect(started.status).toBe(200)
    expect(orderInProduction.status).toBe('IN_PRODUCTION')

    const submitted = await app.request(
      `/api/v1/production/tasks/${task.id}/status`,
      requestInit('PATCH', employeeCookie, { status: 'QUALITY_CHECK' }),
    )
    const earlyReady = await app.request(
      `/api/v1/dashboard/orders/${orderId}/status`,
      requestInit('PATCH', managerCookie, { status: 'READY' }),
    )
    const completed = await app.request(
      `/api/v1/production/tasks/${task.id}/status`,
      requestInit('PATCH', managerCookie, {
        status: 'COMPLETED',
        note: 'Quality approved',
      }),
    )
    const orderReady = await prisma.order.findUniqueOrThrow({ where: { id: orderId } })
    const history = await prisma.productionActivity.findMany({
      where: { taskId: task.id },
      orderBy: { createdAt: 'asc' },
    })
    const orderHistory = await prisma.orderStatusHistory.findMany({
      where: { orderId, source: 'PRODUCTION' },
    })

    expect(submitted.status).toBe(200)
    expect(earlyReady.status).toBe(409)
    expect(completed.status).toBe(200)
    expect(orderReady.status).toBe('READY')
    expect(history.map((activity) => activity.type)).toContain('STATUS_CHANGED')
    expect(orderHistory.map((entry) => entry.toStatus)).toEqual([
      'IN_PRODUCTION',
      'READY',
    ])
  })
})
