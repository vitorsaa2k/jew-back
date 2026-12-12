import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { ErrorDetail } from '../types/api.ts'

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  DATABASE_ERROR: 'DATABASE_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES]

export class AppError extends Error {
  readonly statusCode: ContentfulStatusCode
  readonly code: ErrorCode
  readonly details: ErrorDetail[]

  constructor(
    message: string,
    statusCode: ContentfulStatusCode,
    code: ErrorCode,
    details: ErrorDetail[] = [],
  ) {
    super(message)
    this.name = new.target.name
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Invalid request', details: ErrorDetail[] = []) {
    super(message, 400, ERROR_CODES.VALIDATION_ERROR, details)
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401, ERROR_CODES.UNAUTHORIZED)
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Access denied') {
    super(message, 403, ERROR_CODES.FORBIDDEN)
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404, ERROR_CODES.NOT_FOUND)
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, 409, ERROR_CODES.CONFLICT)
  }
}

export class InternalError extends AppError {
  constructor(message = 'Internal server error') {
    super(message, 500, ERROR_CODES.INTERNAL_ERROR)
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = 'Request payload is too large') {
    super(message, 413, ERROR_CODES.PAYLOAD_TOO_LARGE)
  }
}

export class RateLimitedError extends AppError {
  constructor(message = 'Too many requests. Try again later.') {
    super(message, 429, ERROR_CODES.RATE_LIMITED)
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service unavailable') {
    super(message, 503, ERROR_CODES.SERVICE_UNAVAILABLE)
  }
}
