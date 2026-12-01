import { createMiddleware } from 'hono/factory'
import { getCookie } from 'hono/cookie'
import { env } from '../../config/env.ts'
import { ForbiddenError, UnauthorizedError } from '../errors/app-error.ts'
import type { Permission } from '../auth/permissions.ts'
import { hasAnyPermission } from '../auth/permissions.ts'
import type { AppEnv } from '../types/hono.ts'
import type { SessionService } from '../../modules/auth/session.service.ts'
import { clearSessionCookie } from '../../modules/auth/session-cookie.ts'
import type { Role } from '../../generated/prisma/enums.ts'

export function createRequireAuth(sessions: SessionService) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const token = getCookie(c, env.SESSION_COOKIE_NAME)

    if (!token) {
      throw new UnauthorizedError('Authentication required')
    }

    const session = await sessions.validate(token)

    if (!session) {
      clearSessionCookie(c)
      throw new UnauthorizedError('Session is invalid or has expired')
    }

    c.set('user', session.user)
    c.set('sessionId', session.sessionId)

    await next()
  })
}

export function createOptionalAuth(sessions: SessionService) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const token = getCookie(c, env.SESSION_COOKIE_NAME)
    c.set('optionalUser', undefined)

    if (token) {
      const session = await sessions.validate(token)

      if (session) {
        c.set('optionalUser', session.user)
      }
    }

    await next()
  })
}

export function createRequireRole(...roles: Role[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const user = c.get('user')

    if (!user) {
      throw new UnauthorizedError('Authentication required')
    }

    if (!roles.includes(user.role)) {
      throw new ForbiddenError('You do not have the required role')
    }

    await next()
  })
}

export function createRequirePermission(...permissions: Permission[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const user = c.get('user')

    if (!user) {
      throw new UnauthorizedError('Authentication required')
    }

    if (!hasAnyPermission(user.role, permissions)) {
      throw new ForbiddenError('You do not have permission to perform this action')
    }

    await next()
  })
}
