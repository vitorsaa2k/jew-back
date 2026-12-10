import { describe, expect, it } from 'vitest'
import {
  createTestContext,
  seedAuthenticatedUser,
} from '../../test-utils/test-app.ts'

interface SyncBody {
  data: {
    provider: string
    configured: boolean
    currency: string
    requestedMaterials: number
    quotesReceived: number
    saved: number
    skippedDuplicates: number
    unmatchedQuotes: number
    invalidQuotes: number
  }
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

describe('metal rate sync route', () => {
  it('rejects unauthenticated and unauthorized requests', async () => {
    const context = await setup()
    const anonymous = await context.app.request('/api/v1/pricing/rates/sync', {
      method: 'POST',
    })
    const employee = await context.app.request('/api/v1/pricing/rates/sync', {
      method: 'POST',
      headers: { cookie: context.employee.cookie },
    })

    expect(anonymous.status).toBe(401)
    expect(employee.status).toBe(403)
  })

  it('synchronizes provider rates and skips duplicates on repeat', async () => {
    const context = await setup()
    const first = await context.app.request('/api/v1/pricing/rates/sync', {
      method: 'POST',
      headers: { cookie: context.manager.cookie },
    })
    const firstBody = (await first.json()) as SyncBody

    expect(first.status).toBe(200)
    expect(firstBody.data).toMatchObject({
      provider: 'mock',
      configured: true,
      requestedMaterials: 2,
      saved: 2,
      skippedDuplicates: 0,
    })
    expect(context.rates.records).toHaveLength(2)

    const second = await context.app.request('/api/v1/pricing/rates/sync', {
      method: 'POST',
      headers: { cookie: context.manager.cookie },
    })
    const secondBody = (await second.json()) as SyncBody

    expect(second.status).toBe(200)
    expect(secondBody.data.saved).toBe(0)
    expect(secondBody.data.skippedDuplicates).toBe(2)
    expect(context.rates.records).toHaveLength(2)
  })
})
