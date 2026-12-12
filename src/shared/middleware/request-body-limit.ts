import { bodyLimit } from 'hono/body-limit'
import { createMiddleware } from 'hono/factory'
import { ERROR_CODES } from '../errors/app-error.ts'
import { errorResponse } from '../http/response.ts'
import type { AppEnv } from '../types/hono.ts'

export interface RequestBodyLimitOptions {
  maxSize: number
}

export function createRequestBodyLimit({ maxSize }: RequestBodyLimitOptions) {
  const limit = bodyLimit({
    maxSize,
    onError: (c) =>
      c.json(
        errorResponse(ERROR_CODES.PAYLOAD_TOO_LARGE, 'Request payload is too large'),
        413,
      ),
  })

  return createMiddleware<AppEnv>(async (c, next) => {
    if (c.req.method === 'GET' || c.req.method === 'HEAD') {
      return next()
    }

    const contentType = c.req.header('content-type')?.toLowerCase() ?? ''
    if (contentType.includes('multipart/form-data')) {
      return next()
    }

    return limit(c, next)
  })
}
