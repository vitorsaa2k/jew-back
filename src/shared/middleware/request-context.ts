import { randomUUID } from 'node:crypto'
import { createMiddleware } from 'hono/factory'
import type { AppEnv } from '../types/hono.ts'

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/

export interface RequestContextOptions {
  nodeEnv: string
  now?: () => number
}

function validRequestId(value: string | undefined): string | null {
  if (!value) {
    return null
  }

  const trimmed = value.trim()
  return REQUEST_ID_PATTERN.test(trimmed) ? trimmed : null
}

export function createRequestContext({
  nodeEnv,
  now = Date.now,
}: RequestContextOptions) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const requestId =
      validRequestId(c.req.header('x-request-id')) ?? randomUUID()

    c.set('requestId', requestId)
    c.header('X-Request-Id', requestId)

    const startedAt = now()
    let unhandledError: unknown = null

    try {
      await next()
    } catch (error) {
      unhandledError = error
      throw error
    } finally {
      if (nodeEnv !== 'test') {
        console.log(
          JSON.stringify({
            level: unhandledError ? 'error' : 'info',
            type: 'request',
            requestId,
            method: c.req.method,
            path: c.req.path,
            status: unhandledError ? 500 : c.res.status,
            durationMs: now() - startedAt,
            userId: c.get('user')?.id ?? null,
          }),
        )
      }
    }
  })
}
