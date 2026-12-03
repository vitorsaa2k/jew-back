import { describe, expect, it } from 'vitest'
import { createTestContext, seedAuthenticatedUser } from '../../test-utils/test-app.ts'

type TestContext = ReturnType<typeof createTestContext>

interface CustomerBody {
  data: {
    customer: {
      id: string
      userId: string | null
      name: string
      email: string
      phone: string | null
      city: string | null
    }
  }
}

interface CustomerListBody {
  data: {
    items: Array<{ id: string; email: string }>
    pagination: { total: number }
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

async function registerCustomer(context: TestContext, email = 'customer@example.com') {
  const response = await context.app.request(
    '/api/v1/auth/register',
    requestInit('POST', undefined, {
      name: 'Test Customer',
      email,
      password: 'Password123',
    }),
  )

  return response
}

describe('customer routes', () => {
  it('creates and links a customer profile on registration', async () => {
    const context = createTestContext()
    const response = await registerCustomer(context)

    expect(response.status).toBe(201)
    expect(context.customers.records).toHaveLength(1)
    expect(context.customers.records[0]?.email).toBe('customer@example.com')
    expect(context.customers.records[0]?.userId).toBe(context.users.records[0]?.id)
  })

  it('lets a customer read and update their own profile', async () => {
    const context = createTestContext()
    const customer = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'customer@example.com',
      role: 'CUSTOMER',
    })
    await context.customerService.ensureForUser(customer.user)

    const getResponse = await context.app.request(
      '/api/v1/customers/me',
      requestInit('GET', customer.cookie),
    )
    const getBody = (await getResponse.json()) as CustomerBody

    expect(getResponse.status).toBe(200)
    expect(getBody.data.customer.email).toBe('customer@example.com')
    expect(getBody.data.customer.userId).toBe(customer.user.id)

    const patchResponse = await context.app.request(
      '/api/v1/customers/me',
      requestInit('PATCH', customer.cookie, { phone: '11999999999', city: 'Sao Paulo' }),
    )
    const patchBody = (await patchResponse.json()) as CustomerBody

    expect(patchResponse.status).toBe(200)
    expect(patchBody.data.customer.phone).toBe('11999999999')
    expect(patchBody.data.customer.city).toBe('Sao Paulo')
  })

  it('blocks staff from the customer self profile', async () => {
    const context = createTestContext()
    const manager = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'manager@example.com',
      role: 'MANAGER',
    })

    const response = await context.app.request(
      '/api/v1/customers/me',
      requestInit('GET', manager.cookie),
    )

    expect(response.status).toBe(403)
  })

  it('lets managers list and create customers', async () => {
    const context = createTestContext()
    const manager = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'manager@example.com',
      role: 'MANAGER',
    })

    const createResponse = await context.app.request(
      '/api/v1/dashboard/customers',
      requestInit('POST', manager.cookie, {
        name: 'Maria Silva',
        email: 'maria@example.com',
        phone: '1133334444',
      }),
    )
    const createBody = (await createResponse.json()) as CustomerBody

    expect(createResponse.status).toBe(201)
    expect(createBody.data.customer.email).toBe('maria@example.com')

    const listResponse = await context.app.request(
      '/api/v1/dashboard/customers?search=maria',
      requestInit('GET', manager.cookie),
    )
    const listBody = (await listResponse.json()) as CustomerListBody

    expect(listResponse.status).toBe(200)
    expect(listBody.data.items.map((item) => item.email)).toEqual(['maria@example.com'])
  })

  it('rejects duplicate customer emails', async () => {
    const context = createTestContext()
    const manager = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'manager@example.com',
      role: 'MANAGER',
    })
    const payload = { name: 'Maria Silva', email: 'maria@example.com' }

    await context.app.request(
      '/api/v1/dashboard/customers',
      requestInit('POST', manager.cookie, payload),
    )
    const response = await context.app.request(
      '/api/v1/dashboard/customers',
      requestInit('POST', manager.cookie, payload),
    )
    const body = (await response.json()) as ErrorBody

    expect(response.status).toBe(409)
    expect(body.error.code).toBe('CONFLICT')
  })
})
