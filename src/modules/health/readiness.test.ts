import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { errorHandler } from '../../shared/errors/error-handler.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { createHealthRoutes } from './health.routes.ts'
import { createReadinessService } from './readiness.service.ts'

describe('readiness service', () => {
  it('reports ready when all required dependencies respond', async () => {
    const service = createReadinessService({
      databasePing: async () => undefined,
      redisPing: async () => undefined,
    })

    const result = await service.check()

    expect(result.ready).toBe(true)
    expect(result.checks).toEqual({ database: 'ok', redis: 'ok' })
  })

  it('skips Redis when jobs are disabled', async () => {
    const service = createReadinessService({
      databasePing: async () => undefined,
    })

    const result = await service.check()

    expect(result.ready).toBe(true)
    expect(result.checks.redis).toBe('skipped')
  })

  it('reports not ready when the database is down', async () => {
    const service = createReadinessService({
      databasePing: async () => {
        throw new Error('database down')
      },
    })

    const result = await service.check()

    expect(result.ready).toBe(false)
    expect(result.checks.database).toBe('down')
  })

  it('reports not ready when Redis is down', async () => {
    const service = createReadinessService({
      databasePing: async () => undefined,
      redisPing: async () => {
        throw new Error('redis down')
      },
    })

    const result = await service.check()

    expect(result.ready).toBe(false)
    expect(result.checks.redis).toBe('down')
  })

  it('times out a hanging probe', async () => {
    const service = createReadinessService({
      databasePing: () => new Promise(() => {}),
      timeoutMs: 5,
    })

    const result = await service.check()

    expect(result.ready).toBe(false)
    expect(result.checks.database).toBe('down')
  })
})

describe('health routes', () => {
  function createApp(readinessService: ReturnType<typeof createReadinessService>) {
    const app = new Hono<AppEnv>()
    app.onError(errorHandler)
    app.route('/api/v1/health', createHealthRoutes({ readinessService }))
    return app
  }

  it('returns 200 when ready', async () => {
    const app = createApp(
      createReadinessService({ databasePing: async () => undefined }),
    )

    const response = await app.request('/api/v1/health/ready')

    expect(response.status).toBe(200)
    const body = (await response.json()) as {
      success: boolean
      data: { ready: boolean; checks: Record<string, string> }
    }
    expect(body.success).toBe(true)
    expect(body.data.ready).toBe(true)
    expect(body.data.checks.database).toBe('ok')
  })

  it('returns 503 with failed checks when not ready', async () => {
    const app = createApp(
      createReadinessService({
        databasePing: async () => {
          throw new Error('down')
        },
      }),
    )

    const response = await app.request('/api/v1/health/ready')

    expect(response.status).toBe(503)
    const body = (await response.json()) as {
      success: boolean
      error: { code: string; details: { path: string }[] }
    }
    expect(body.success).toBe(false)
    expect(body.error.code).toBe('SERVICE_UNAVAILABLE')
    expect(body.error.details[0]?.path).toBe('database')
  })

  it('keeps liveness independent of dependencies', async () => {
    const app = createApp(
      createReadinessService({
        databasePing: async () => {
          throw new Error('down')
        },
      }),
    )

    const response = await app.request('/api/v1/health')

    expect(response.status).toBe(200)
  })
})
