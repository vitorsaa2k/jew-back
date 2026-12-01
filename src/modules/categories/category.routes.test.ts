import { describe, expect, it } from 'vitest'
import { createTestContext, seedAuthenticatedUser } from '../../test-utils/test-app.ts'

type TestApp = ReturnType<typeof createTestContext>['app']

interface CategoryBody {
  id: string
  name: string
  slug: string
  description: string | null
  isActive: boolean
}

interface CategoryListBody {
  data: { categories: CategoryBody[] }
}

interface CategoryBodyResponse {
  data: { category: CategoryBody }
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

async function createCategory(app: TestApp, cookie: string | undefined, body: unknown) {
  const response = await app.request('/api/v1/categories', requestInit('POST', cookie, body))
  const parsed = (await response.json()) as CategoryBodyResponse & ErrorBody

  return { response, body: parsed }
}

describe('category routes', () => {
  it('lists only active categories publicly', async () => {
    const { app, categories } = await setup()
    await categories.create({ name: 'Rings', slug: 'rings' })
    await categories.create({ name: 'Archived', slug: 'archived' })
    const archived = categories.records[1]!
    await categories.update(archived.id, { isActive: false })

    const response = await app.request('/api/v1/categories')
    const body = (await response.json()) as CategoryListBody

    expect(response.status).toBe(200)
    expect(body.data.categories.map((category) => category.slug)).toEqual(['rings'])
  })

  it('lets managers include inactive categories', async () => {
    const { app, categories, manager } = await setup()
    await categories.create({ name: 'Rings', slug: 'rings' })
    await categories.create({ name: 'Archived', slug: 'archived' })
    const archived = categories.records[1]!
    await categories.update(archived.id, { isActive: false })

    const response = await app.request('/api/v1/categories?includeInactive=true', {
      headers: { cookie: manager.cookie },
    })
    const body = (await response.json()) as CategoryListBody

    expect(response.status).toBe(200)
    expect(body.data.categories).toHaveLength(2)
  })

  it('creates categories as a manager', async () => {
    const { app, manager } = await setup()

    const { response, body } = await createCategory(app, manager.cookie, {
      name: 'Necklaces',
      slug: 'necklaces',
      description: 'Chain and pendant necklaces',
    })

    expect(response.status).toBe(201)
    expect(body.data.category.slug).toBe('necklaces')
    expect(body.data.category.description).toBe('Chain and pendant necklaces')
  })

  it('rejects duplicate names and slugs', async () => {
    const { app, categories, manager } = await setup()
    await categories.create({ name: 'Rings', slug: 'rings' })

    const duplicateName = await createCategory(app, manager.cookie, {
      name: 'Rings',
      slug: 'other',
    })
    const duplicateSlug = await createCategory(app, manager.cookie, {
      name: 'Other',
      slug: 'rings',
    })

    expect(duplicateName.response.status).toBe(409)
    expect(duplicateSlug.response.status).toBe(409)
  })

  it('blocks employees from creating categories', async () => {
    const { app, employee } = await setup()

    const { response } = await createCategory(app, employee.cookie, {
      name: 'Rings',
      slug: 'rings',
    })

    expect(response.status).toBe(403)
  })

  it('rejects invalid slugs', async () => {
    const { app, manager } = await setup()

    const { response, body } = await createCategory(app, manager.cookie, {
      name: 'Rings',
      slug: 'Rings And More',
    })

    expect(response.status).toBe(400)
    expect(body.error.code).toBe('VALIDATION_ERROR')
  })

  it('updates and soft-deletes categories', async () => {
    const { app, categories, manager } = await setup()
    const category = await categories.create({ name: 'Rings', slug: 'rings' })

    const updateResponse = await app.request(
      `/api/v1/categories/${category.id}`,
      requestInit('PATCH', manager.cookie, { name: 'Rings and Bands', isActive: false }),
    )
    const updateBody = (await updateResponse.json()) as CategoryBodyResponse

    const publicDetail = await app.request(`/api/v1/categories/${category.id}`)
    const adminDetail = await app.request(
      `/api/v1/categories/${category.id}?includeInactive=true`,
      { headers: { cookie: manager.cookie } },
    )

    const deleteResponse = await app.request(
      `/api/v1/categories/${category.id}`,
      requestInit('DELETE', manager.cookie),
    )

    expect(updateResponse.status).toBe(200)
    expect(updateBody.data.category.name).toBe('Rings and Bands')
    expect(publicDetail.status).toBe(404)
    expect(adminDetail.status).toBe(200)
    expect(deleteResponse.status).toBe(200)
    expect(categories.records).toHaveLength(0)
  })

  it('returns 404 for unknown categories', async () => {
    const { app, manager } = await setup()

    const response = await app.request(
      '/api/v1/categories/00000000-0000-4000-8000-000000000000',
      requestInit('PATCH', manager.cookie, { name: 'Unknown' }),
    )

    expect(response.status).toBe(404)
  })
})
