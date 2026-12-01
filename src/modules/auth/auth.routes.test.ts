import { describe, expect, it } from 'vitest'
import {
  createTestContext,
  getSessionCookie,
  getSessionSetCookie,
  seedUser,
  sessionCookieHeader,
} from '../../test-utils/test-app.ts'

interface AuthResponseBody {
  success: boolean
  data: {
    user: {
      id: string
      name: string
      email: string
      role: string
      isActive: boolean
    }
  }
  message: string
}

interface ErrorResponseBody {
  success: boolean
  error: {
    code: string
    message: string
  }
}

function jsonRequest(_path: string, body: unknown, cookie?: string) {
  return {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  }
}

describe('auth routes', () => {
  it('registers a customer, sets an HttpOnly cookie and auto-logs in', async () => {
    const { app } = createTestContext()

    const response = await app.request(
      '/api/v1/auth/register',
      jsonRequest('/api/v1/auth/register', {
        name: 'Alice',
        email: 'alice@example.com',
        password: 'Password123',
      }),
    )

    expect(response.status).toBe(201)
    const body = (await response.json()) as AuthResponseBody
    expect(body.success).toBe(true)
    expect(body.data.user.role).toBe('CUSTOMER')
    expect(JSON.stringify(body)).not.toContain('passwordHash')

    const setCookie = getSessionSetCookie(response)
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('SameSite=Lax')
    expect(setCookie).not.toContain('Secure')

    const token = getSessionCookie(response)
    expect(token).toBeTruthy()

    const me = await app.request('/api/v1/auth/me', {
      headers: { cookie: sessionCookieHeader(token ?? '') },
    })
    expect(me.status).toBe(200)
  })

  it('rejects public role escalation on registration', async () => {
    const { app } = createTestContext()

    const response = await app.request(
      '/api/v1/auth/register',
      jsonRequest('/api/v1/auth/register', {
        name: 'Mallory',
        email: 'mallory@example.com',
        password: 'Password123',
        role: 'OWNER',
      }),
    )

    expect(response.status).toBe(400)
    const body = (await response.json()) as ErrorResponseBody
    expect(body.error.code).toBe('VALIDATION_ERROR')
  })

  it('rejects duplicate registrations', async () => {
    const { app } = createTestContext()
    const body = { name: 'Alice', email: 'alice@example.com', password: 'Password123' }

    await app.request('/api/v1/auth/register', jsonRequest('/api/v1/auth/register', body))
    const response = await app.request(
      '/api/v1/auth/register',
      jsonRequest('/api/v1/auth/register', body),
    )

    expect(response.status).toBe(409)
    const errorBody = (await response.json()) as ErrorResponseBody
    expect(errorBody.error.code).toBe('CONFLICT')
  })

  it('rejects unauthenticated /me requests', async () => {
    const { app } = createTestContext()

    const response = await app.request('/api/v1/auth/me')

    expect(response.status).toBe(401)
    const body = (await response.json()) as ErrorResponseBody
    expect(body.error.code).toBe('UNAUTHORIZED')
  })

  it('rejects invalid session cookies and clears them', async () => {
    const { app } = createTestContext()

    const response = await app.request('/api/v1/auth/me', {
      headers: { cookie: sessionCookieHeader('invalid-token') },
    })

    expect(response.status).toBe(401)
    expect(getSessionSetCookie(response)).toContain('Max-Age=0')
  })

  it('logs in with valid credentials', async () => {
    const { app } = createTestContext()
    await app.request(
      '/api/v1/auth/register',
      jsonRequest('/api/v1/auth/register', {
        name: 'Alice',
        email: 'alice@example.com',
        password: 'Password123',
      }),
    )

    const response = await app.request(
      '/api/v1/auth/login',
      jsonRequest('/api/v1/auth/login', {
        email: 'alice@example.com',
        password: 'Password123',
      }),
    )

    expect(response.status).toBe(200)
    expect(getSessionCookie(response)).toBeTruthy()
  })

  it('returns a generic error for invalid credentials', async () => {
    const { app } = createTestContext()
    await app.request(
      '/api/v1/auth/register',
      jsonRequest('/api/v1/auth/register', {
        name: 'Alice',
        email: 'alice@example.com',
        password: 'Password123',
      }),
    )

    const response = await app.request(
      '/api/v1/auth/login',
      jsonRequest('/api/v1/auth/login', {
        email: 'alice@example.com',
        password: 'WrongPassword',
      }),
    )

    expect(response.status).toBe(401)
    const body = (await response.json()) as ErrorResponseBody
    expect(body.error.message).toBe('Invalid email or password')
  })

  it('rejects inactive accounts on login', async () => {
    const { app, users } = createTestContext()
    await seedUser(users, {
      email: 'inactive@example.com',
      role: 'CUSTOMER',
      isActive: false,
    })

    const response = await app.request(
      '/api/v1/auth/login',
      jsonRequest('/api/v1/auth/login', {
        email: 'inactive@example.com',
        password: 'Password123',
      }),
    )

    expect(response.status).toBe(403)
  })

  it('logs out, clears the cookie and invalidates the session', async () => {
    const { app } = createTestContext()
    const registered = await app.request(
      '/api/v1/auth/register',
      jsonRequest('/api/v1/auth/register', {
        name: 'Alice',
        email: 'alice@example.com',
        password: 'Password123',
      }),
    )
    const token = getSessionCookie(registered) ?? ''
    const cookie = sessionCookieHeader(token)

    const logout = await app.request('/api/v1/auth/logout', {
      method: 'POST',
      headers: { cookie },
    })

    expect(logout.status).toBe(200)
    expect(getSessionSetCookie(logout)).toContain('Max-Age=0')

    const me = await app.request('/api/v1/auth/me', { headers: { cookie } })
    expect(me.status).toBe(401)
  })

  it('treats logout without a session as idempotent', async () => {
    const { app } = createTestContext()

    const response = await app.request('/api/v1/auth/logout', { method: 'POST' })

    expect(response.status).toBe(200)
  })
})
