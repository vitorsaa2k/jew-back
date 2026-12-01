import type { NotFoundHandler } from 'hono'
import { errorResponse } from '../http/response.ts'
import { ERROR_CODES } from './app-error.ts'

export const notFoundHandler: NotFoundHandler = (c) => {
  return c.json(
    errorResponse(ERROR_CODES.NOT_FOUND, `Route ${c.req.method} ${c.req.path} not found`),
    404,
  )
}
