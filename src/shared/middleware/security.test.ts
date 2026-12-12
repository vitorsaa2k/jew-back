import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { errorHandler } from '../errors/error-handler.ts'
import type { AppEnv } from '../types/hono.ts'
import { createOriginGuard } from './origin-guard.ts'
import { createRateLimiter } from './rate-limit.ts'
import { createRequestBodyLimit } from './request-body-limit.ts'
import { createRequestContext } from './request-context.ts'

interface ErrorBody {
  success: boolean
  error: { code: string; message: string }
}

describe('request context', () => {
  it('returns a provided request ID', async () => {
    const app = new Hono<AppEnv>()
    app.use('*', createRequestContext({ nodeEnv: 'test' }))
    app.get('/', (c) => c.text('ok'))

    const response = await app.request('/', {
      headers: { 'x-request-id': 'req-123' },
    })

    expect(response.headers.get('x-request-id')).toBe('req-123')
  })

  it('generates a request ID when the header is invalid', async () => {
    const app = new Hono<AppEnv>()
    app.use('*', createRequestContext({ nodeEnv: 'test' }))
    app.get('/', (c) => c.text('ok'))

    const response = await app.request('/', {
      headers: { 'x-request-id': 'not valid <>' },
    })

    expect(response.headers.get('x-request-id')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    )
  })
})

describe('origin guard', () => {
  function createGuardedApp() {
    const app = new Hono<AppEnv>()
    app.use(
      '*',
      createOriginGuard({
        allowedOrigins: ['http://localhost:5173'],
        exemptPaths: ['/api/v1/payments/webhook'],
      }),
    )
    app.onError(errorHandler)
    app.post('/', (c) => c.text('ok'))
    app.post('/api/v1/payments/webhook', (c) => c.text('webhook'))
    return app
  }

  it('allows the configured frontend origin', async () => {
    const response = await createGuardedApp().request('/', {
      method: 'POST',
      headers: { origin: 'http://localhost:5173' },
    })

    expect(response.status).toBe(200)
  })

  it('allows non-browser requests without an origin', async () => {
    const response = await createGuardedApp().request('/', { method: 'POST' })

    expect(response.status).toBe(200)
  })

  it('rejects an unknown origin', async () => {
    const response = await createGuardedApp().request('/', {
      method: 'POST',
      headers: { origin: 'https://evil.example' },
    })

    expect(response.status).toBe(403)

    const body = (await response.json()) as ErrorBody
    expect(body.error.code).toBe('FORBIDDEN')
  })

  it('rejects cross-site requests without an origin', async () => {
    const response = await createGuardedApp().request('/', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site' },
    })

    expect(response.status).toBe(403)
  })

  it('exempts the payment webhook', async () => {
    const response = await createGuardedApp().request('/api/v1/payments/webhook', {
      method: 'POST',
      headers: { origin: 'https://payments.example' },
    })

    expect(response.status).toBe(200)
  })

  it('does not block safe methods', async () => {
    const app = new Hono<AppEnv>()
    app.use('*', createOriginGuard({ allowedOrigins: ['http://localhost:5173'] }))
    app.get('/', (c) => c.text('ok'))

    const response = await app.request('/', {
      headers: { origin: 'https://evil.example' },
    })

    expect(response.status).toBe(200)
  })
})

describe('rate limiter', () => {
  it('limits requests per client and resets after the window', async () => {
    let now = 1_000
    const app = new Hono<AppEnv>()
    app.use(
      '*',
      createRateLimiter({
        scope: 'test',
        max: 2,
        windowMs: 60_000,
        now: () => now,
      }),
    )
    app.post('/', (c) => c.text('ok'))

    const request = (ip: string) =>
      app.request('/', {
        method: 'POST',
        headers: { 'x-forwarded-for': ip },
      })

    expect((await request('203.0.113.1')).status).toBe(200)
    expect((await request('203.0.113.1')).status).toBe(200)

    const limited = await request('203.0.113.1')
    expect(limited.status).toBe(429)
    expect(limited.headers.get('retry-after')).toBe('60')

    const body = (await limited.json()) as ErrorBody
    expect(body.error.code).toBe('RATE_LIMITED')

    expect((await request('203.0.113.2')).status).toBe(200)

    now += 60_001
    expect((await request('203.0.113.1')).status).toBe(200)
  })

  it('does not limit when disabled', async () => {
    const app = new Hono<AppEnv>()
    app.use(
      '*',
      createRateLimiter({
        scope: 'test',
        max: 1,
        windowMs: 60_000,
        enabled: false,
      }),
    )
    app.post('/', (c) => c.text('ok'))

    expect((await app.request('/', { method: 'POST' })).status).toBe(200)
    expect((await app.request('/', { method: 'POST' })).status).toBe(200)
  })
})

describe('request body limit', () => {
  it('rejects oversized JSON bodies with a stable error code', async () => {
    const app = new Hono<AppEnv>()
    app.use('*', createRequestBodyLimit({ maxSize: 16 }))
    app.post('/', (c) => c.text('ok'))

    const response = await app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ value: 'this body is too large' }),
    })

    expect(response.status).toBe(413)

    const body = (await response.json()) as ErrorBody
    expect(body.error.code).toBe('PAYLOAD_TOO_LARGE')
  })

  it('leaves multipart uploads to route-specific limits', async () => {
    const app = new Hono<AppEnv>()
    app.use('*', createRequestBodyLimit({ maxSize: 16 }))
    app.post('/', (c) => c.text('ok'))

    const response = await app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'multipart/form-data; boundary=test' },
      body: 'x'.repeat(32),
    })

    expect(response.status).toBe(200)
  })
})
