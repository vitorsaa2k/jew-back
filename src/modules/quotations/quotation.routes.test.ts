import { describe, expect, it } from 'vitest'
import { createTestContext, seedAuthenticatedUser } from '../../test-utils/test-app.ts'

type TestContext = Awaited<ReturnType<typeof setup>>

interface QuotationBody {
  data: {
    quotation: {
      id: string
      status: string
      customRequest: { id: string; status: string } | null
      breakdown: { finalPrice: string; subtotal: string }
    }
  }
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
  const manager = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'manager@example.com',
    role: 'MANAGER',
  })
  const customer = await context.customerService.ensureForUser(customerUser.user)
  const customRequest = await context.customRequests.create({
    customerId: customer.id,
    jewelryType: 'Engagement ring',
    description: 'A custom gold ring with an oval sapphire.',
  })

  return { ...context, customerUser, manager, customer, customRequest }
}

async function createQuotation(
  context: TestContext,
  cookie: string,
  overrides: Record<string, unknown> = {},
) {
  const response = await context.app.request(
    '/api/v1/quotations',
    requestInit('POST', cookie, {
      customRequestId: context.customRequest.id,
      materialCost: '1000',
      laborCost: '100',
      additionalCosts: '50',
      discount: '50',
      manualAdjustment: '10',
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      estimatedDeliveryDays: 15,
      ...overrides,
    }),
  )
  const body = (await response.json()) as QuotationBody & ErrorBody

  return { response, body }
}

describe('quotation routes', () => {
  it('creates a draft quotation with a server-computed final price', async () => {
    const context = await setup()

    const created = await createQuotation(context, context.manager.cookie)

    expect(created.response.status).toBe(201)
    expect(created.body.data.quotation.status).toBe('DRAFT')
    expect(created.body.data.quotation.breakdown.finalPrice).toBe('1110.0000')
    expect(context.customRequests.records[0]?.status).toBe('UNDER_REVIEW')
  })

  it('sends and accepts a quotation, updating the linked request', async () => {
    const context = await setup()
    const created = await createQuotation(context, context.manager.cookie)
    const quotationId = created.body.data.quotation.id

    const sendResponse = await context.app.request(
      `/api/v1/quotations/${quotationId}/send`,
      requestInit('POST', context.manager.cookie),
    )
    const sendBody = (await sendResponse.json()) as QuotationBody

    expect(sendResponse.status).toBe(200)
    expect(sendBody.data.quotation.status).toBe('SENT')
    expect(context.customRequests.records[0]?.status).toBe('QUOTED')
    expect(
      context.notifications.records.find(
        (notification) =>
          notification.type === 'NEW_QUOTATION' &&
          notification.userId === context.customerUser.user.id,
      ),
    ).toBeDefined()

    const acceptResponse = await context.app.request(
      `/api/v1/quotations/${quotationId}/accept`,
      requestInit('POST', context.customerUser.cookie),
    )
    const acceptBody = (await acceptResponse.json()) as QuotationBody

    expect(acceptResponse.status).toBe(200)
    expect(acceptBody.data.quotation.status).toBe('ACCEPTED')
    expect(acceptBody.data.quotation.customRequest?.status).toBe('ACCEPTED')
    expect(context.customRequests.records[0]?.status).toBe('ACCEPTED')
    expect(
      context.notifications.records.find(
        (notification) =>
          notification.type === 'QUOTATION_ACCEPTED' &&
          notification.userId === context.manager.user.id,
      ),
    ).toBeDefined()
  })

  it('lets a customer reject a sent quotation', async () => {
    const context = await setup()
    const created = await createQuotation(context, context.manager.cookie)
    const quotationId = created.body.data.quotation.id

    await context.app.request(
      `/api/v1/quotations/${quotationId}/send`,
      requestInit('POST', context.manager.cookie),
    )
    const response = await context.app.request(
      `/api/v1/quotations/${quotationId}/reject`,
      requestInit('POST', context.customerUser.cookie),
    )
    const body = (await response.json()) as QuotationBody

    expect(response.status).toBe(200)
    expect(body.data.quotation.status).toBe('REJECTED')
    expect(context.customRequests.records[0]?.status).toBe('REJECTED')
  })

  it('blocks managers from accepting quotations', async () => {
    const context = await setup()
    const created = await createQuotation(context, context.manager.cookie)
    const quotationId = created.body.data.quotation.id

    await context.app.request(
      `/api/v1/quotations/${quotationId}/send`,
      requestInit('POST', context.manager.cookie),
    )
    const response = await context.app.request(
      `/api/v1/quotations/${quotationId}/accept`,
      requestInit('POST', context.manager.cookie),
    )

    expect(response.status).toBe(403)
  })

  it('locks draft edits after sending', async () => {
    const context = await setup()
    const created = await createQuotation(context, context.manager.cookie)
    const quotationId = created.body.data.quotation.id

    await context.app.request(
      `/api/v1/quotations/${quotationId}/send`,
      requestInit('POST', context.manager.cookie),
    )
    const response = await context.app.request(
      `/api/v1/quotations/${quotationId}`,
      requestInit('PATCH', context.manager.cookie, { laborCost: '200' }),
    )

    expect(response.status).toBe(409)
  })

  it('expires overdue quotations lazily', async () => {
    const context = await setup()
    const created = await createQuotation(context, context.manager.cookie)
    const quotationId = created.body.data.quotation.id

    await context.app.request(
      `/api/v1/quotations/${quotationId}/send`,
      requestInit('POST', context.manager.cookie),
    )

    const record = context.quotations.records[0]

    if (!record) {
      throw new Error('Quotation not found')
    }

    record.expiresAt = new Date(Date.now() - 1000)

    const response = await context.app.request(
      `/api/v1/quotations/${quotationId}`,
      requestInit('GET', context.customerUser.cookie),
    )
    const body = (await response.json()) as QuotationBody

    expect(response.status).toBe(200)
    expect(body.data.quotation.status).toBe('EXPIRED')
    expect(context.customRequests.records[0]?.status).toBe('EXPIRED')
  })

  it('rejects quotations whose final price is not positive', async () => {
    const context = await setup()

    const response = await context.app.request(
      '/api/v1/quotations',
      requestInit('POST', context.manager.cookie, {
        customRequestId: context.customRequest.id,
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    )
    const body = (await response.json()) as ErrorBody

    expect(response.status).toBe(400)
    expect(body.error.code).toBe('VALIDATION_ERROR')
  })

  it('blocks customers from creating quotations', async () => {
    const context = await setup()

    const response = await context.app.request(
      '/api/v1/quotations',
      requestInit('POST', context.customerUser.cookie, {
        customRequestId: context.customRequest.id,
        materialCost: '100',
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    )

    expect(response.status).toBe(403)
  })
})
