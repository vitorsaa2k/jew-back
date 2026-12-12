import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import { env } from '../../config/env.ts'
import { parseJson } from '../../shared/validation/validate.ts'
import { successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { createRequireAuth } from '../../shared/middleware/auth.ts'
import { createRateLimiter } from '../../shared/middleware/rate-limit.ts'
import type { AuthService } from './auth.service.ts'
import type { SessionService } from './session.service.ts'
import { loginSchema, registerSchema } from './auth.schemas.ts'
import { clearSessionCookie, getSessionCookieConfig, setSessionCookie } from './session-cookie.ts'

export interface AuthRouteDeps {
  authService: AuthService
  sessionService: SessionService
}

export function createAuthRoutes({ authService, sessionService }: AuthRouteDeps) {
  const routes = new Hono<AppEnv>()
  const requireAuth = createRequireAuth(sessionService)
  const authRateLimit = createRateLimiter({
    scope: 'auth',
    max: env.AUTH_RATE_LIMIT_MAX,
    windowMs: env.AUTH_RATE_LIMIT_WINDOW_SECONDS * 1_000,
    trustProxy: env.TRUST_PROXY,
    enabled: env.RATE_LIMIT_ENABLED && env.NODE_ENV !== 'test',
  })

  routes.post('/register', authRateLimit, async (c) => {
    const input = await parseJson(c, registerSchema)
    const result = await authService.register(input)

    setSessionCookie(c, result.token)

    return c.json(successResponse({ user: result.user }, 'Customer registered successfully'), 201)
  })

  routes.post('/login', authRateLimit, async (c) => {
    const input = await parseJson(c, loginSchema)
    const result = await authService.login(input)

    setSessionCookie(c, result.token)

    return c.json(successResponse({ user: result.user }, 'Login successful'))
  })

  routes.post('/logout', async (c) => {
    const token = getCookie(c, getSessionCookieConfig().name)

    await authService.logout(token)
    clearSessionCookie(c)

    return c.json(successResponse(null, 'Logged out successfully'))
  })

  routes.get('/me', requireAuth, (c) => {
    return c.json(successResponse({ user: c.get('user') }, 'Authenticated user retrieved'))
  })

  return routes
}
