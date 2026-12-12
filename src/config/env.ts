import 'dotenv/config'
import { z } from 'zod'

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z
      .string()
      .min(1)
      .refine(
        (value) => /^postgres(ql)?:\/\//.test(value),
        'DATABASE_URL must be a PostgreSQL connection string',
      ),
    FRONTEND_URL: z.url(),
    DEFAULT_CURRENCY: z
      .string()
      .regex(/^[A-Z]{3}$/, 'DEFAULT_CURRENCY must be a three-letter ISO 4217 code')
      .default('BRL'),
    SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must contain at least 32 characters'),
    SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(7),
    SESSION_COOKIE_NAME: z
      .string()
      .regex(/^[A-Za-z0-9_-]+$/, 'SESSION_COOKIE_NAME contains invalid characters')
      .default('jew_session'),
    SESSION_COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    SESSION_COOKIE_SECURE: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    SESSION_COOKIE_DOMAIN: z.string().min(1).optional(),
    STORAGE_DRIVER: z.enum(['local']).default('local'),
    STORAGE_LOCAL_DIR: z.string().trim().min(1).default('storage/uploads'),
    STORAGE_MAX_FILE_BYTES: z.coerce
      .number()
      .int()
      .min(1)
      .max(50_000_000)
      .default(5_242_880),
    PAYMENT_PROVIDER: z.enum(['mock']).default('mock'),
    PAYMENT_WEBHOOK_SECRET: z
      .string()
      .min(16, 'PAYMENT_WEBHOOK_SECRET must contain at least 16 characters')
      .optional(),
    REDIS_URL: z
      .string()
      .regex(/^rediss?:\/\//, 'REDIS_URL must be a Redis connection string')
      .default('redis://localhost:6380'),
    JOBS_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    RATE_LIMIT_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10_000).default(20),
    AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(1).max(3_600).default(60),
    WEBHOOK_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100_000).default(120),
    WEBHOOK_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(1).max(3_600).default(60),
    TRUST_PROXY: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    REQUEST_BODY_LIMIT_BYTES: z.coerce
      .number()
      .int()
      .min(1_024)
      .max(50_000_000)
      .default(1_048_576),
    QUOTATION_EXPIRY_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(1440).default(10),
    METAL_RATE_SYNC_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(1440).default(30),
    NOTIFICATION_SWEEP_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(1440).default(5),
    EMAIL_PROVIDER: z.enum(['mock', 'disabled']).default('mock'),
    EMAIL_FROM: z.email().default('no-reply@example.com'),
    WHATSAPP_PROVIDER: z.enum(['disabled']).default('disabled'),
    METAL_PRICE_PROVIDER: z.enum(['mock', 'disabled']).default('mock'),
  })
  .superRefine((value, ctx) => {
    if (value.SESSION_COOKIE_SAME_SITE === 'none' && value.SESSION_COOKIE_SECURE !== true) {
      ctx.addIssue({
        code: 'custom',
        path: ['SESSION_COOKIE_SECURE'],
        message: 'SESSION_COOKIE_SECURE must be true when SESSION_COOKIE_SAME_SITE is "none"',
      })
    }

    if (value.NODE_ENV === 'production' && !value.PAYMENT_WEBHOOK_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['PAYMENT_WEBHOOK_SECRET'],
        message: 'PAYMENT_WEBHOOK_SECRET is required in production',
      })
    }

    if (value.NODE_ENV === 'production' && value.METAL_PRICE_PROVIDER === 'mock') {
      ctx.addIssue({
        code: 'custom',
        path: ['METAL_PRICE_PROVIDER'],
        message: 'METAL_PRICE_PROVIDER must not be "mock" in production',
      })
    }

    if (value.NODE_ENV === 'production' && value.SESSION_COOKIE_SECURE === false) {
      ctx.addIssue({
        code: 'custom',
        path: ['SESSION_COOKIE_SECURE'],
        message: 'SESSION_COOKIE_SECURE must not be false in production',
      })
    }
  })

export type Env = z.infer<typeof envSchema>

export class EnvironmentValidationError extends Error {
  constructor(issues: string[]) {
    super(`Invalid environment configuration:\n${issues.map((issue) => `- ${issue}`).join('\n')}`)
    this.name = 'EnvironmentValidationError'
  }
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source)

  if (!result.success) {
    throw new EnvironmentValidationError(
      result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    )
  }

  return Object.freeze(result.data)
}

export const env = loadEnv()
