import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { createAppDependencies } from '../../container.ts'
import { prisma, disconnectDatabase } from '../../shared/database/prisma.ts'
import { hashPassword } from '../auth/password.ts'
import { getSessionCookie } from '../../test-utils/test-app.ts'

const deps = createAppDependencies()
const app = createApp(deps)
let managerCookie = ''
let customerCookie = ''

interface CustomRequestBody {
  data: { customRequest: { id: string; status: string } }
}

interface QuotationBody {
  data: { quotation: { id: string; status: string } }
}

async function resetBusiness() {
  await prisma.quotation.deleteMany()
  await prisma.customOrderRequest.deleteMany()
  await prisma.customer.deleteMany()
}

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

async function jsonBody<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

beforeAll(async () => {
  await prisma.quotation.deleteMany()
  await prisma.customOrderRequest.deleteMany()
  await prisma.customer.deleteMany()
  await prisma.session.deleteMany()
  await prisma.user.deleteMany()

  const manager = await prisma.user.create({
    data: {
      name: 'Manager',
      email: 'manager-phase4@example.com',
      passwordHash: await hashPassword('Password123'),
      role: 'MANAGER',
    },
  })
  const managerSession = await deps.sessionService.create(manager.id)
  managerCookie = `${process.env.SESSION_COOKIE_NAME ?? 'jew_session'}=${managerSession.token}`

  const registerResponse = await app.request('/api/v1/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Customer Phase 4',
      email: 'customer-phase4@example.com',
      password: 'Password123',
    }),
  })
  const token = getSessionCookie(registerResponse)

  if (!token) {
    throw new Error('Customer session cookie missing')
  }

  customerCookie = `${process.env.SESSION_COOKIE_NAME ?? 'jew_session'}=${token}`
})

beforeEach(async () => {
  await resetBusiness()
})

afterAll(async () => {
  await resetBusiness()
  await disconnectDatabase()
})

describe('phase 4 database integration', () => {
  it('persists customers, custom requests and accepted quotations', async () => {
    const requestResponse = await app.request(
      '/api/v1/custom-requests',
      requestInit('POST', customerCookie, {
        jewelryType: 'Engagement ring',
        description: 'A custom gold ring with an oval sapphire.',
      }),
    )
    const requestBody = await jsonBody<CustomRequestBody>(requestResponse)

    expect(requestResponse.status).toBe(201)

    const quotationResponse = await app.request(
      '/api/v1/quotations',
      requestInit('POST', managerCookie, {
        customRequestId: requestBody.data.customRequest.id,
        materialCost: '1000',
        laborCost: '100',
        additionalCosts: '50',
        discount: '50',
        manualAdjustment: '10',
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        estimatedDeliveryDays: 15,
      }),
    )
    const quotationBody = await jsonBody<QuotationBody>(quotationResponse)

    expect(quotationResponse.status).toBe(201)
    expect(quotationBody.data.quotation.status).toBe('DRAFT')

    await app.request(
      `/api/v1/quotations/${quotationBody.data.quotation.id}/send`,
      requestInit('POST', managerCookie),
    )
    const acceptResponse = await app.request(
      `/api/v1/quotations/${quotationBody.data.quotation.id}/accept`,
      requestInit('POST', customerCookie),
    )

    expect(acceptResponse.status).toBe(200)

    const quotation = await prisma.quotation.findUniqueOrThrow({
      where: { id: quotationBody.data.quotation.id },
    })
    const customRequest = await prisma.customOrderRequest.findUniqueOrThrow({
      where: { id: requestBody.data.customRequest.id },
    })
    const customer = await prisma.customer.findFirst({
      where: { email: 'customer-phase4@example.com' },
    })

    expect(quotation.status).toBe('ACCEPTED')
    expect(quotation.finalPrice.toFixed(4)).toBe('1110.0000')
    expect(customRequest.status).toBe('ACCEPTED')
    expect(customer?.userId).not.toBeNull()
  })

  it('enforces quotation price constraints in PostgreSQL', async () => {
    const customer = await prisma.customer.create({
      data: {
        name: 'Constraint Customer',
        email: 'constraint@example.com',
      },
    })

    await expect(
      prisma.quotation.create({
        data: {
          customerId: customer.id,
          currency: 'BRL',
          materialCost: '0',
          laborCost: '0',
          additionalCosts: '0',
          discount: '0',
          manualAdjustment: '0',
          finalPrice: '0',
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      }),
    ).rejects.toThrow()
  })
})
