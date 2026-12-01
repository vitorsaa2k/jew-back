import { Hono } from 'hono'
import { z } from 'zod'
import { describe, expect, it } from 'vitest'
import { AppError, ERROR_CODES } from '../errors/app-error.ts'
import { errorHandler } from '../errors/error-handler.ts'
import { parseJson, parseParams, parseQuery } from './validate.ts'

function buildApp() {
  const app = new Hono()
  app.onError(errorHandler)

  app.post('/items', async (c) => {
    const body = await parseJson(
      c,
      z.object({
        name: z.string().min(1),
        quantity: z.coerce.number().int().positive(),
      }),
    )

    return c.json({ success: true, data: body, message: 'ok' })
  })

  app.get('/items', (c) => {
    const query = parseQuery(c, z.object({ page: z.coerce.number().int().min(1).default(1) }))
    return c.json({ success: true, data: query, message: 'ok' })
  })

  app.get('/items/:id', (c) => {
    const params = parseParams(c, z.object({ id: z.coerce.number().int().positive() }))
    return c.json({ success: true, data: params, message: 'ok' })
  })

  return app
}

interface ValidationErrorBody {
  success: boolean
  error: {
    code: string
    message: string
    details: Array<{ path: string; message: string; code: string }>
  }
}

describe('parseJson', () => {
  it('returns validated data', async () => {
    const app = buildApp()
    const response = await app.request('/items', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Ring', quantity: '2' }),
    })

    expect(response.status).toBe(200)
    const body = (await response.json()) as { data: { name: string; quantity: number } }
    expect(body.data).toEqual({ name: 'Ring', quantity: 2 })
  })

  it('returns validation details for invalid data', async () => {
    const app = buildApp()
    const response = await app.request('/items', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '', quantity: -1 }),
    })

    expect(response.status).toBe(400)
    const body = (await response.json()) as ValidationErrorBody
    expect(body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR)
    expect(body.error.details.some((detail) => detail.path === 'name')).toBe(true)
    expect(body.error.details.some((detail) => detail.path === 'quantity')).toBe(true)
  })

  it('rejects malformed JSON', async () => {
    const app = buildApp()
    const response = await app.request('/items', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not-json',
    })

    expect(response.status).toBe(400)
    const body = (await response.json()) as ValidationErrorBody
    expect(body.error.message).toBe('Request body must be valid JSON')
  })
})

describe('parseQuery and parseParams', () => {
  it('coerces query parameters', async () => {
    const app = buildApp()
    const response = await app.request('/items?page=2')

    expect(response.status).toBe(200)
    const body = (await response.json()) as { data: { page: number } }
    expect(body.data.page).toBe(2)
  })

  it('rejects invalid query parameters', async () => {
    const app = buildApp()
    const response = await app.request('/items?page=0')

    expect(response.status).toBe(400)
  })

  it('coerces route parameters', async () => {
    const app = buildApp()
    const response = await app.request('/items/42')

    expect(response.status).toBe(200)
    const body = (await response.json()) as { data: { id: number } }
    expect(body.data.id).toBe(42)
  })
})

describe('thrown AppError', () => {
  it('keeps status code, code and details', async () => {
    const app = new Hono()
    app.onError(errorHandler)
    app.get('/boom', () => {
      throw new AppError('Conflict detected', 409, ERROR_CODES.CONFLICT, [
        { path: 'sku', message: 'Already exists', code: 'custom' },
      ])
    })

    const response = await app.request('/boom')
    expect(response.status).toBe(409)
    const body = (await response.json()) as ValidationErrorBody
    expect(body.error.code).toBe(ERROR_CODES.CONFLICT)
    expect(body.error.details).toHaveLength(1)
  })
})
