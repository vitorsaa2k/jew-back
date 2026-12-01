import type { Context } from 'hono'
import type { ZodError, ZodType, output as ZodOutput } from 'zod'
import { ValidationError } from '../errors/app-error.ts'
import type { ErrorDetail } from '../types/api.ts'

function formatIssues(error: ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join('.') : 'root',
    message: issue.message,
    code: issue.code,
  }))
}

function parseOrThrow<Schema extends ZodType>(
  schema: Schema,
  input: unknown,
  message: string,
): ZodOutput<Schema> {
  const result = schema.safeParse(input)

  if (!result.success) {
    throw new ValidationError(message, formatIssues(result.error))
  }

  return result.data
}

export async function parseJson<Schema extends ZodType>(
  c: Context,
  schema: Schema,
): Promise<ZodOutput<Schema>> {
  let body: unknown

  try {
    body = await c.req.json()
  } catch {
    throw new ValidationError('Request body must be valid JSON')
  }

  return parseOrThrow(schema, body, 'Invalid request body')
}

export function parseQuery<Schema extends ZodType>(
  c: Context,
  schema: Schema,
): ZodOutput<Schema> {
  return parseOrThrow(schema, c.req.query(), 'Invalid query parameters')
}

export function parseParams<Schema extends ZodType>(
  c: Context,
  schema: Schema,
): ZodOutput<Schema> {
  return parseOrThrow(schema, c.req.param(), 'Invalid route parameters')
}
