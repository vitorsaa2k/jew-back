import { createMiddleware } from 'hono/factory'
import { ForbiddenError } from '../errors/app-error.ts'
import type { AppEnv } from '../types/hono.ts'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

function normalizeOrigin(value: string | undefined): string | null {
  if (!value) {
    return null
  }

  try {
    const url = new URL(value)
    return url.origin === 'null' ? null : url.origin
  } catch {
    return null
  }
}

export interface OriginGuardOptions {
  allowedOrigins: string[]
  exemptPaths?: string[]
}

export function createOriginGuard({
  allowedOrigins,
  exemptPaths = [],
}: OriginGuardOptions) {
  const allowed = new Set(
    allowedOrigins
      .map((origin) => normalizeOrigin(origin))
      .filter((origin): origin is string => origin !== null),
  )
  const exemptions = new Set(exemptPaths)

  return createMiddleware<AppEnv>(async (c, next) => {
    if (SAFE_METHODS.has(c.req.method) || exemptions.has(c.req.path)) {
      return next()
    }

    const requestOrigin = normalizeOrigin(c.req.url)
    const origin = c.req.header('origin')
    const secFetchSite = c.req.header('sec-fetch-site')?.toLowerCase()

    if (!origin) {
      if (secFetchSite === 'cross-site') {
        throw new ForbiddenError('Cross-origin request rejected')
      }

      return next()
    }

    const normalized = normalizeOrigin(origin)

    if (
      !normalized ||
      (!allowed.has(normalized) && normalized !== requestOrigin)
    ) {
      throw new ForbiddenError('Cross-origin request rejected')
    }

    return next()
  })
}
