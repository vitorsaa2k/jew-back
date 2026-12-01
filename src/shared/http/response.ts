import type { Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { ApiErrorBody, ApiSuccess, ErrorDetail } from '../types/api.ts'

export function successResponse<T>(
  data: T,
  message = 'Operation completed successfully',
): ApiSuccess<T> {
  return { success: true, data, message }
}

export function errorResponse(
  code: string,
  message: string,
  details?: ErrorDetail[],
): ApiErrorBody {
  return {
    success: false,
    error: {
      code,
      message,
      ...(details && details.length > 0 ? { details } : {}),
    },
  }
}

export function ok<T>(
  c: Context,
  data: T,
  message?: string,
  status: ContentfulStatusCode = 200,
) {
  return c.json(successResponse(data, message), status)
}
