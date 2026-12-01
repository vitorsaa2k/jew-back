import { describe, expect, it } from 'vitest'
import { createApp } from './app.ts'

const app = createApp()

interface HealthBody {
  success: boolean
  data: {
    status: string
    uptime: number
    timestamp: string
  }
  message: string
}

interface ErrorBody {
  success: boolean
  error: {
    code: string
    message: string
  }
}

describe('GET /api/v1/health', () => {
  it('returns the success envelope', async () => {
    const response = await app.request('/api/v1/health')

    expect(response.status).toBe(200)

    const body = (await response.json()) as HealthBody
    expect(body.success).toBe(true)
    expect(body.data.status).toBe('ok')
    expect(typeof body.data.uptime).toBe('number')
    expect(typeof body.data.timestamp).toBe('string')
    expect(body.message).toBe('Service is healthy')
  })

  it('sets security headers', async () => {
    const response = await app.request('/api/v1/health')

    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('x-frame-options')).toBe('SAMEORIGIN')
  })
})

describe('not found handler', () => {
  it('returns a structured 404 response', async () => {
    const response = await app.request('/api/v1/does-not-exist')

    expect(response.status).toBe(404)

    const body = (await response.json()) as ErrorBody
    expect(body.success).toBe(false)
    expect(body.error.code).toBe('NOT_FOUND')
    expect(body.error.message).toContain('/api/v1/does-not-exist')
  })
})
