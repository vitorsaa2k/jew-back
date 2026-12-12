import type { Context, ErrorHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { ZodError } from 'zod'
import { env } from '../../config/env.ts'
import { errorResponse } from '../http/response.ts'
import type { AppEnv } from '../types/hono.ts'
import type { ErrorDetail } from '../types/api.ts'
import { AppError, ERROR_CODES } from './app-error.ts'
import { isRecordNotFoundError, isUniqueConstraintError } from '../database/prisma-errors.ts'

function codeForStatus(status: number): string {
  switch (status) {
    case 400:
    case 422:
      return ERROR_CODES.VALIDATION_ERROR
    case 401:
      return ERROR_CODES.UNAUTHORIZED
    case 403:
      return ERROR_CODES.FORBIDDEN
    case 404:
      return ERROR_CODES.NOT_FOUND
    case 409:
      return ERROR_CODES.CONFLICT
    case 413:
      return ERROR_CODES.PAYLOAD_TOO_LARGE
    case 429:
      return ERROR_CODES.RATE_LIMITED
    case 503:
      return ERROR_CODES.SERVICE_UNAVAILABLE
    default:
      return ERROR_CODES.INTERNAL_ERROR
  }
}

function formatZodIssues(error: ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join('.') : 'root',
    message: issue.message,
    code: issue.code,
  }))
}

export const errorHandler: ErrorHandler = (error, c) => {
  if (error instanceof AppError) {
    return c.json(
      errorResponse(error.code, error.message, error.details),
      error.statusCode,
    )
  }

  if (error instanceof ZodError) {
    return c.json(
      errorResponse(ERROR_CODES.VALIDATION_ERROR, 'Invalid request', formatZodIssues(error)),
      400,
    )
  }

  if (error instanceof HTTPException) {
    const status = error.status
    const message =
      status >= 500 && env.NODE_ENV === 'production' ? 'Internal server error' : error.message

    return c.json(errorResponse(codeForStatus(status), message), status)
  }

  if (isUniqueConstraintError(error)) {
    return c.json(
      errorResponse(ERROR_CODES.CONFLICT, 'A record with this value already exists'),
      409,
    )
  }

  if (isRecordNotFoundError(error)) {
    return c.json(errorResponse(ERROR_CODES.NOT_FOUND, 'Resource not found'), 404)
  }

  const requestId =
    (c as Context<AppEnv>).get('requestId') ?? 'unknown'

  console.error(
    `[${c.req.method} ${c.req.path}] [requestId=${requestId}] Unhandled error`,
    error,
  )

  const message =
    env.NODE_ENV === 'production'
      ? 'Internal server error'
      : error instanceof Error
        ? error.message
        : String(error)

  return c.json(errorResponse(ERROR_CODES.INTERNAL_ERROR, message), 500)
}
