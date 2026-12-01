import { describe, expect, it } from 'vitest'
import {
  createTestContext,
  seedAuthenticatedUser,
  sessionCookieHeader,
} from '../../test-utils/test-app.ts'

type TestApp = ReturnType<typeof createTestContext>['app']

interface MaterialBody {
  id: string
  code: string
  name: string
  isActive: boolean
  purities: Array<{ id: string; code: string; factor: string; isActive: boolean }>
}

interface MaterialListBody {
  data: { materials: MaterialBody[] }
}

interface MaterialBodyResponse {
  data: { material: MaterialBody }
}

interface PurityBodyResponse {
  data: { purity: { id: string; code: string; factor: string; isActive: boolean } }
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

function authHeaders(cookie: string) {
  return { cookie }
}

function jsonRequest(method: string, cookie: string | undefined, body?: unknown): RequestInit {
  return {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(cookie ? authHeaders(cookie) : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }
}

async function listMaterials(app: TestApp, cookie?: string, query = '') {
  const response = await app.request(
    `/api/v1/materials${query}`,
    cookie ? { headers: authHeaders(cookie) } : {},
  )
  const body = (await response.json()) as MaterialListBody

  return { response, body }
}

async function createMaterial(app: TestApp, cookie: string | undefined, body: unknown) {
  const response = await app.request('/api/v1/materials', jsonRequest('POST', cookie, body))
  return { response, body: (await response.json()) as MaterialBodyResponse & ErrorBody }
}

describe('material routes', () => {
  it('lists active seeded materials publicly', async () => {
    const { app } = await setup()

    const { response, body } = await listMaterials(app)

    expect(response.status).toBe(200)
    expect(body.data.materials.map((material) => material.code)).toEqual(['GOLD', 'SILVER'])
    expect(body.data.materials[0]?.purities.map((purity) => purity.code)).toEqual([
      '14K',
      '18K',
      '24K',
    ])
  })

  it('hides inactive materials and purities from public requests', async () => {
    const { app, manager, materials } = await setup()
    const gold = await materials.findByCode('GOLD')
    await materials.update(gold!.id, { isActive: false })
    const silver = await materials.findByCode('SILVER')
    const purity = silver!.purities[0]!
    await materials.updatePurity(silver!.id, purity.id, { isActive: false })

    const publicList = await listMaterials(app)
    const adminList = await listMaterials(app, manager.cookie, '?includeInactive=true')

    expect(publicList.body.data.materials.map((material) => material.code)).toEqual(['SILVER'])
    expect(publicList.body.data.materials[0]?.purities).toHaveLength(1)
    expect(adminList.body.data.materials.map((material) => material.code)).toEqual([
      'GOLD',
      'SILVER',
    ])
  })

  it('blocks anonymous includeInactive requests', async () => {
    const { app } = await setup()

    const { response } = await listMaterials(app, undefined, '?includeInactive=true')

    expect(response.status).toBe(403)
  })

  it('lets managers create materials and rejects duplicate codes', async () => {
    const { app, manager } = await setup()

    const created = await createMaterial(app, manager.cookie, {
      code: 'platinum',
      name: 'Platinum',
    })
    const duplicate = await createMaterial(app, manager.cookie, {
      code: 'PLATINUM',
      name: 'Other Platinum',
    })

    expect(created.response.status).toBe(201)
    expect(created.body.data.material.code).toBe('PLATINUM')
    expect(duplicate.response.status).toBe(409)
    expect(duplicate.body.error.code).toBe('CONFLICT')
  })

  it('blocks employees from creating materials', async () => {
    const { app, employee } = await setup()

    const { response } = await createMaterial(app, employee.cookie, {
      code: 'PLATINUM',
      name: 'Platinum',
    })

    expect(response.status).toBe(403)
  })

  it('creates and updates material purities', async () => {
    const { app, manager, materials } = await setup()
    const gold = await materials.findByCode('GOLD')

    const created = await app.request(
      `/api/v1/materials/${gold!.id}/purities`,
      jsonRequest('POST', manager.cookie, {
        code: '22K',
        name: '22 Karat Gold',
        factor: '0.9167',
      }),
    )
    const createdBody = (await created.json()) as PurityBodyResponse

    const updated = await app.request(
      `/api/v1/materials/${gold!.id}/purities/${createdBody.data.purity.id}`,
      jsonRequest('PATCH', manager.cookie, { factor: '0.9166', isActive: false }),
    )
    const updatedBody = (await updated.json()) as PurityBodyResponse

    expect(created.status).toBe(201)
    expect(createdBody.data.purity.factor).toBe('0.9167')
    expect(updated.status).toBe(200)
    expect(updatedBody.data.purity.factor).toBe('0.9166')
    expect(updatedBody.data.purity.isActive).toBe(false)
  })

  it('rejects invalid purity factors', async () => {
    const { app, manager, materials } = await setup()
    const gold = await materials.findByCode('GOLD')

    const response = await app.request(
      `/api/v1/materials/${gold!.id}/purities`,
      jsonRequest('POST', manager.cookie, {
        code: '30K',
        name: '30 Karat Gold',
        factor: '1.2',
      }),
    )

    expect(response.status).toBe(400)
  })

  it('returns 404 for unknown material ids', async () => {
    const { app } = await setup()

    const response = await app.request('/api/v1/materials/00000000-0000-4000-8000-000000000000')

    expect(response.status).toBe(404)
  })

  it('requires authentication for writes', async () => {
    const { app } = await setup()

    const response = await app.request(
      '/api/v1/materials',
      jsonRequest('POST', undefined, { code: 'PLATINUM', name: 'Platinum' }),
    )

    expect(response.status).toBe(401)
  })

  it('rejects malformed request bodies with validation details', async () => {
    const { app, manager } = await setup()

    const response = await app.request(
      '/api/v1/materials',
      jsonRequest('POST', manager.cookie, { code: 'P', name: 'P' }),
    )
    const body = (await response.json()) as ErrorBody

    expect(response.status).toBe(400)
    expect(body.error.code).toBe('VALIDATION_ERROR')
  })

  it('treats invalid session cookies as anonymous for public reads', async () => {
    const { app } = await setup()

    const response = await app.request('/api/v1/materials', {
      headers: { cookie: sessionCookieHeader('invalid-token') },
    })

    expect(response.status).toBe(200)
  })
})
