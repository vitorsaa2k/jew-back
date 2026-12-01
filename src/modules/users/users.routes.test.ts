import { describe, expect, it } from 'vitest'
import {
  createTestContext,
  seedUser,
  sessionCookieHeader,
} from '../../test-utils/test-app.ts'

interface EmployeeBody {
  id: string
  name: string
  email: string
  role: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

interface EmployeeResponseBody {
  success: boolean
  data: {
    user: EmployeeBody
  }
  message: string
}

interface EmployeeListResponseBody {
  success: boolean
  data: {
    items: EmployeeBody[]
    pagination: {
      page: number
      pageSize: number
      total: number
      totalPages: number
    }
  }
}

interface ErrorResponseBody {
  success: boolean
  error: {
    code: string
    message: string
  }
}

type TestApp = ReturnType<typeof createTestContext>['app']

async function setup() {
  const context = createTestContext()
  const owner = await seedUser(context.users, {
    email: 'owner@example.com',
    role: 'OWNER',
  })
  const manager = await seedUser(context.users, {
    email: 'manager@example.com',
    role: 'MANAGER',
  })
  const employee = await seedUser(context.users, {
    email: 'employee@example.com',
    role: 'EMPLOYEE',
  })
  const customer = await seedUser(context.users, {
    email: 'customer@example.com',
    role: 'CUSTOMER',
  })

  async function tokenFor(userId: string) {
    return (await context.sessionService.create(userId)).token
  }

  return { ...context, owner, manager, employee, customer, tokenFor }
}

function jsonInit(method: string, token: string | undefined, body?: unknown): RequestInit {
  return {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token ? { cookie: sessionCookieHeader(token) } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }
}

async function listEmployees(app: TestApp, token: string, query = '') {
  const response = await app.request(`/api/v1/employees${query}`, {
    headers: { cookie: sessionCookieHeader(token) },
  })
  const body = (await response.json()) as EmployeeListResponseBody

  return { response, body }
}

describe('employee routes', () => {
  it('requires authentication', async () => {
    const { app } = await setup()

    const response = await app.request('/api/v1/employees')

    expect(response.status).toBe(401)
  })

  it('blocks employees and customers from listing staff', async () => {
    const { app, employee, customer, tokenFor } = await setup()

    const employeeResponse = await app.request('/api/v1/employees', {
      headers: { cookie: sessionCookieHeader(await tokenFor(employee.id)) },
    })
    const customerResponse = await app.request('/api/v1/employees', {
      headers: { cookie: sessionCookieHeader(await tokenFor(customer.id)) },
    })

    expect(employeeResponse.status).toBe(403)
    expect(customerResponse.status).toBe(403)
  })

  it('lets managers list only employees', async () => {
    const { app, manager, tokenFor } = await setup()

    const { response, body } = await listEmployees(app, await tokenFor(manager.id))

    expect(response.status).toBe(200)
    expect(body.data.items).toHaveLength(1)
    expect(body.data.items.map((user) => user.role)).toEqual(['EMPLOYEE'])
    expect(body.data.pagination).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1 })
  })

  it('lets the owner list managers and employees but not customers', async () => {
    const { app, owner, tokenFor } = await setup()

    const { response, body } = await listEmployees(app, await tokenFor(owner.id))

    expect(response.status).toBe(200)
    expect(body.data.items.map((user) => user.role).sort()).toEqual(['EMPLOYEE', 'MANAGER'])
    expect(body.data.items.map((user) => user.email)).not.toContain('customer@example.com')
  })

  it('lets managers create employees without exposing password hashes', async () => {
    const { app, manager, tokenFor } = await setup()
    const token = await tokenFor(manager.id)

    const response = await app.request(
      '/api/v1/employees',
      jsonInit('POST', token, {
        name: 'New Employee',
        email: 'NEW@example.com',
        password: 'Password123',
      }),
    )
    const body = (await response.json()) as EmployeeResponseBody

    expect(response.status).toBe(201)
    expect(body.data.user.role).toBe('EMPLOYEE')
    expect(body.data.user.email).toBe('new@example.com')
    expect(JSON.stringify(body)).not.toContain('passwordHash')
  })

  it('blocks managers from creating managers', async () => {
    const { app, manager, tokenFor } = await setup()

    const response = await app.request(
      '/api/v1/employees',
      jsonInit('POST', await tokenFor(manager.id), {
        name: 'New Manager',
        email: 'new-manager@example.com',
        password: 'Password123',
        role: 'MANAGER',
      }),
    )

    expect(response.status).toBe(403)
  })

  it('lets the owner create managers', async () => {
    const { app, owner, tokenFor } = await setup()

    const response = await app.request(
      '/api/v1/employees',
      jsonInit('POST', await tokenFor(owner.id), {
        name: 'New Manager',
        email: 'new-manager@example.com',
        password: 'Password123',
        role: 'MANAGER',
      }),
    )
    const body = (await response.json()) as EmployeeResponseBody

    expect(response.status).toBe(201)
    expect(body.data.user.role).toBe('MANAGER')
  })

  it('rejects duplicate employee emails', async () => {
    const { app, owner, tokenFor } = await setup()

    const response = await app.request(
      '/api/v1/employees',
      jsonInit('POST', await tokenFor(owner.id), {
        name: 'Duplicate',
        email: 'EMPLOYEE@example.com',
        password: 'Password123',
        role: 'EMPLOYEE',
      }),
    )
    const body = (await response.json()) as ErrorResponseBody

    expect(response.status).toBe(409)
    expect(body.error.code).toBe('CONFLICT')
  })

  it('rejects invalid employee payloads', async () => {
    const { app, owner, tokenFor } = await setup()

    const response = await app.request(
      '/api/v1/employees',
      jsonInit('POST', await tokenFor(owner.id), {
        name: 'A',
        email: 'not-an-email',
        password: 'short',
        role: 'OWNER',
      }),
    )

    expect(response.status).toBe(400)
  })

  it('rejects invalid list pagination', async () => {
    const { app, owner, tokenFor } = await setup()

    const { response } = await listEmployees(app, await tokenFor(owner.id), '?page=0')

    expect(response.status).toBe(400)
  })

  it('updates an employee name', async () => {
    const { app, owner, employee, tokenFor } = await setup()

    const response = await app.request(
      `/api/v1/employees/${employee.id}`,
      jsonInit('PATCH', await tokenFor(owner.id), { name: 'Renamed Employee' }),
    )
    const body = (await response.json()) as EmployeeResponseBody

    expect(response.status).toBe(200)
    expect(body.data.user.name).toBe('Renamed Employee')
  })

  it('deactivates an employee and invalidates their session', async () => {
    const { app, owner, employee, tokenFor } = await setup()
    const employeeToken = await tokenFor(employee.id)

    const response = await app.request(
      `/api/v1/employees/${employee.id}`,
      jsonInit('PATCH', await tokenFor(owner.id), { isActive: false }),
    )
    const body = (await response.json()) as EmployeeResponseBody

    expect(response.status).toBe(200)
    expect(body.data.user.isActive).toBe(false)

    const me = await app.request('/api/v1/auth/me', {
      headers: { cookie: sessionCookieHeader(employeeToken) },
    })
    expect(me.status).toBe(401)
  })

  it('blocks self-deactivation', async () => {
    const { app, owner, tokenFor } = await setup()

    const response = await app.request(
      `/api/v1/employees/${owner.id}`,
      jsonInit('PATCH', await tokenFor(owner.id), { isActive: false }),
    )

    expect(response.status).toBe(403)
  })

  it('blocks managers from managing other managers', async () => {
    const { app, manager, users, tokenFor } = await setup()
    const otherManager = await seedUser(users, {
      email: 'manager-2@example.com',
      role: 'MANAGER',
    })

    const response = await app.request(
      `/api/v1/employees/${otherManager.id}`,
      jsonInit('PATCH', await tokenFor(manager.id), { name: 'Renamed' }),
    )

    expect(response.status).toBe(403)
  })

  it('rejects invalid employee ids', async () => {
    const { app, owner, tokenFor } = await setup()

    const response = await app.request(
      '/api/v1/employees/not-a-uuid',
      jsonInit('PATCH', await tokenFor(owner.id), { name: 'Renamed' }),
    )

    expect(response.status).toBe(400)
  })

  it('rejects empty update payloads', async () => {
    const { app, owner, employee, tokenFor } = await setup()

    const response = await app.request(
      `/api/v1/employees/${employee.id}`,
      jsonInit('PATCH', await tokenFor(owner.id), {}),
    )

    expect(response.status).toBe(400)
  })

  it('keeps the old session valid after a name-only update', async () => {
    const { app, owner, employee, tokenFor } = await setup()
    const employeeToken = await tokenFor(employee.id)

    await app.request(
      `/api/v1/employees/${employee.id}`,
      jsonInit('PATCH', await tokenFor(owner.id), { name: 'Renamed Employee' }),
    )

    const me = await app.request('/api/v1/auth/me', {
      headers: { cookie: sessionCookieHeader(employeeToken) },
    })
    expect(me.status).toBe(200)
  })
})
