import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import { describe, expect, it, vi } from 'vitest'
import { errorHandler } from './error-handler.ts'
import {
  InternalError,
  NotFoundError,
  PayloadTooLargeError,
  RateLimitedError,
} from './app-error.ts'

interface ErrorBody {
  success: boolean
  error: {
    code: string
    message: string
    details?: Array<{ path: string; message: string; code: string }>
  }
}

function buildApp() {
  const app = new Hono()
  app.onError(errorHandler)

  app.get('/not-found', () => {
    throw new NotFoundError('Product not found')
  })

  app.get('/internal', () => {
    throw new InternalError('Unexpected failure')
  })

  app.get('/payload', () => {
    throw new PayloadTooLargeError()
  })

  app.get('/rate-limited', () => {
    throw new RateLimitedError()
  })

  app.get('/http', () => {
    throw new HTTPException(403, { message: 'Forbidden by HTTPException' })
  })

  app.get('/zod', (c) => {
    z.object({ name: z.string() }).parse({})
    return c.json({ success: true })
  })

  app.get('/unknown', () => {
    throw new Error('Database exploded')
  })

  return app
}

describe('errorHandler', () => {
  it('maps AppError to the error envelope', async () => {
    const app = buildApp()
    const response = await app.request('/not-found')

    expect(response.status).toBe(404)
    const body = (await response.json()) as ErrorBody
    expect(body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Product not found' },
    })
  })

  it('maps internal AppError to 500', async () => {
    const app = buildApp()
    const response = await app.request('/internal')

    expect(response.status).toBe(500)
    const body = (await response.json()) as ErrorBody
    expect(body.error.code).toBe('INTERNAL_ERROR')
  })

  it('maps payload and rate-limit errors', async () => {
    const payloadResponse = await buildApp().request('/payload')
    expect(payloadResponse.status).toBe(413)
    const payloadBody = (await payloadResponse.json()) as ErrorBody
    expect(payloadBody.error.code).toBe('PAYLOAD_TOO_LARGE')

    const rateResponse = await buildApp().request('/rate-limited')
    expect(rateResponse.status).toBe(429)
    const rateBody = (await rateResponse.json()) as ErrorBody
    expect(rateBody.error.code).toBe('RATE_LIMITED')
  })

  it('maps HTTPException status and message', async () => {
    const app = buildApp()
    const response = await app.request('/http')

    expect(response.status).toBe(403)
    const body = (await response.json()) as ErrorBody
    expect(body.error.code).toBe('FORBIDDEN')
    expect(body.error.message).toBe('Forbidden by HTTPException')
  })

  it('maps ZodError to VALIDATION_ERROR', async () => {
    const app = buildApp()
    const response = await app.request('/zod')

    expect(response.status).toBe(400)
    const body = (await response.json()) as ErrorBody
    expect(body.error.code).toBe('VALIDATION_ERROR')
    expect(body.error.details?.[0]?.path).toBe('name')
  })

  it('logs and wraps unknown errors', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const app = buildApp()
    const response = await app.request('/unknown')

    expect(response.status).toBe(500)
    const body = (await response.json()) as ErrorBody
    expect(body.error.code).toBe('INTERNAL_ERROR')
    expect(consoleError).toHaveBeenCalled()

    consoleError.mockRestore()
  })
})
