import { describe, expect, it } from 'vitest'
import { EnvironmentValidationError, loadEnv } from './env.ts'

const validEnv = {
  NODE_ENV: 'test',
  PORT: '4000',
  DATABASE_URL: 'postgresql://user:password@localhost:5433/jew?schema=public',
  FRONTEND_URL: 'http://localhost:5173',
  SESSION_SECRET: 'a'.repeat(32),
} satisfies NodeJS.ProcessEnv

describe('loadEnv', () => {
  it('parses a valid environment', () => {
    const env = loadEnv(validEnv)

    expect(env.NODE_ENV).toBe('test')
    expect(env.PORT).toBe(4000)
    expect(env.DATABASE_URL).toBe(validEnv.DATABASE_URL)
  })

  it('applies defaults for NODE_ENV, PORT and session settings', () => {
    const env = loadEnv({
      DATABASE_URL: validEnv.DATABASE_URL,
      FRONTEND_URL: validEnv.FRONTEND_URL,
      SESSION_SECRET: validEnv.SESSION_SECRET,
    })

    expect(env.NODE_ENV).toBe('development')
    expect(env.PORT).toBe(3000)
    expect(env.SESSION_TTL_DAYS).toBe(7)
    expect(env.SESSION_COOKIE_NAME).toBe('jew_session')
    expect(env.SESSION_COOKIE_SAME_SITE).toBe('lax')
    expect(env.SESSION_COOKIE_SECURE).toBeUndefined()
    expect(env.SESSION_COOKIE_DOMAIN).toBeUndefined()
    expect(env.REDIS_URL).toBe('redis://localhost:6380')
    expect(env.JOBS_ENABLED).toBe(true)
    expect(env.QUOTATION_EXPIRY_INTERVAL_MINUTES).toBe(10)
    expect(env.METAL_RATE_SYNC_INTERVAL_MINUTES).toBe(30)
    expect(env.NOTIFICATION_SWEEP_INTERVAL_MINUTES).toBe(5)
    expect(env.EMAIL_PROVIDER).toBe('mock')
    expect(env.EMAIL_FROM).toBe('no-reply@example.com')
    expect(env.WHATSAPP_PROVIDER).toBe('disabled')
    expect(env.METAL_PRICE_PROVIDER).toBe('mock')
    expect(env.RATE_LIMIT_ENABLED).toBe(true)
    expect(env.AUTH_RATE_LIMIT_MAX).toBe(20)
    expect(env.AUTH_RATE_LIMIT_WINDOW_SECONDS).toBe(60)
    expect(env.WEBHOOK_RATE_LIMIT_MAX).toBe(120)
    expect(env.WEBHOOK_RATE_LIMIT_WINDOW_SECONDS).toBe(60)
    expect(env.TRUST_PROXY).toBe(false)
    expect(env.REQUEST_BODY_LIMIT_BYTES).toBe(1_048_576)
  })

  it('parses security limits', () => {
    const env = loadEnv({
      ...validEnv,
      RATE_LIMIT_ENABLED: 'false',
      AUTH_RATE_LIMIT_MAX: '5',
      AUTH_RATE_LIMIT_WINDOW_SECONDS: '30',
      WEBHOOK_RATE_LIMIT_MAX: '500',
      WEBHOOK_RATE_LIMIT_WINDOW_SECONDS: '10',
      TRUST_PROXY: 'true',
      REQUEST_BODY_LIMIT_BYTES: '2048',
    })

    expect(env.RATE_LIMIT_ENABLED).toBe(false)
    expect(env.AUTH_RATE_LIMIT_MAX).toBe(5)
    expect(env.AUTH_RATE_LIMIT_WINDOW_SECONDS).toBe(30)
    expect(env.WEBHOOK_RATE_LIMIT_MAX).toBe(500)
    expect(env.WEBHOOK_RATE_LIMIT_WINDOW_SECONDS).toBe(10)
    expect(env.TRUST_PROXY).toBe(true)
    expect(env.REQUEST_BODY_LIMIT_BYTES).toBe(2048)
  })

  it('parses background job and notification settings', () => {
    const env = loadEnv({
      ...validEnv,
      REDIS_URL: 'rediss://redis.example.com:6380',
      JOBS_ENABLED: 'false',
      QUOTATION_EXPIRY_INTERVAL_MINUTES: '15',
      METAL_RATE_SYNC_INTERVAL_MINUTES: '60',
      NOTIFICATION_SWEEP_INTERVAL_MINUTES: '2',
      EMAIL_PROVIDER: 'disabled',
      EMAIL_FROM: 'alerts@example.com',
      WHATSAPP_PROVIDER: 'disabled',
      METAL_PRICE_PROVIDER: 'disabled',
    })

    expect(env.REDIS_URL).toBe('rediss://redis.example.com:6380')
    expect(env.JOBS_ENABLED).toBe(false)
    expect(env.QUOTATION_EXPIRY_INTERVAL_MINUTES).toBe(15)
    expect(env.METAL_RATE_SYNC_INTERVAL_MINUTES).toBe(60)
    expect(env.NOTIFICATION_SWEEP_INTERVAL_MINUTES).toBe(2)
    expect(env.EMAIL_PROVIDER).toBe('disabled')
    expect(env.EMAIL_FROM).toBe('alerts@example.com')
    expect(env.METAL_PRICE_PROVIDER).toBe('disabled')
  })

  it('rejects invalid background job and notification settings', () => {
    expect(() => loadEnv({ ...validEnv, REDIS_URL: 'http://localhost:6380' })).toThrow(
      /REDIS_URL/,
    )
    expect(() => loadEnv({ ...validEnv, QUOTATION_EXPIRY_INTERVAL_MINUTES: '0' })).toThrow(
      /QUOTATION_EXPIRY_INTERVAL_MINUTES/,
    )
    expect(() => loadEnv({ ...validEnv, METAL_RATE_SYNC_INTERVAL_MINUTES: '1441' })).toThrow(
      /METAL_RATE_SYNC_INTERVAL_MINUTES/,
    )
    expect(() => loadEnv({ ...validEnv, NOTIFICATION_SWEEP_INTERVAL_MINUTES: 'abc' })).toThrow(
      /NOTIFICATION_SWEEP_INTERVAL_MINUTES/,
    )
    expect(() => loadEnv({ ...validEnv, EMAIL_PROVIDER: 'smtp' })).toThrow(/EMAIL_PROVIDER/)
    expect(() => loadEnv({ ...validEnv, EMAIL_FROM: 'not-an-email' })).toThrow(/EMAIL_FROM/)
    expect(() => loadEnv({ ...validEnv, WHATSAPP_PROVIDER: 'mock' })).toThrow(
      /WHATSAPP_PROVIDER/,
    )
    expect(() => loadEnv({ ...validEnv, METAL_PRICE_PROVIDER: 'real' })).toThrow(
      /METAL_PRICE_PROVIDER/,
    )
  })

  it('rejects the mock metal price provider in production', () => {
    expect(() =>
      loadEnv({
        ...validEnv,
        NODE_ENV: 'production',
        PAYMENT_WEBHOOK_SECRET: 'b'.repeat(16),
        METAL_PRICE_PROVIDER: 'mock',
      }),
    ).toThrow(/METAL_PRICE_PROVIDER/)
  })

  it('parses cookie overrides', () => {
    const env = loadEnv({
      ...validEnv,
      SESSION_TTL_DAYS: '30',
      SESSION_COOKIE_NAME: 'custom_session',
      SESSION_COOKIE_SAME_SITE: 'none',
      SESSION_COOKIE_SECURE: 'true',
      SESSION_COOKIE_DOMAIN: 'example.com',
    })

    expect(env.SESSION_TTL_DAYS).toBe(30)
    expect(env.SESSION_COOKIE_NAME).toBe('custom_session')
    expect(env.SESSION_COOKIE_SAME_SITE).toBe('none')
    expect(env.SESSION_COOKIE_SECURE).toBe(true)
    expect(env.SESSION_COOKIE_DOMAIN).toBe('example.com')
  })

  it('rejects a missing DATABASE_URL', () => {
    expect(() =>
      loadEnv({
        NODE_ENV: 'test',
        FRONTEND_URL: validEnv.FRONTEND_URL,
        SESSION_SECRET: validEnv.SESSION_SECRET,
      }),
    ).toThrow(EnvironmentValidationError)
  })

  it('rejects a non-PostgreSQL DATABASE_URL', () => {
    expect(() => loadEnv({ ...validEnv, DATABASE_URL: 'mysql://localhost/jew' })).toThrow(
      /DATABASE_URL/,
    )
  })

  it('rejects an invalid FRONTEND_URL', () => {
    expect(() => loadEnv({ ...validEnv, FRONTEND_URL: 'not-a-url' })).toThrow(/FRONTEND_URL/)
  })

  it('rejects insecure cookies in production', () => {
    expect(() =>
      loadEnv({
        ...validEnv,
        NODE_ENV: 'production',
        PAYMENT_WEBHOOK_SECRET: 'b'.repeat(16),
        METAL_PRICE_PROVIDER: 'disabled',
        SESSION_COOKIE_SECURE: 'false',
      }),
    ).toThrow(/SESSION_COOKIE_SECURE/)
  })

  it('rejects invalid security limits', () => {
    expect(() => loadEnv({ ...validEnv, AUTH_RATE_LIMIT_MAX: '0' })).toThrow(
      /AUTH_RATE_LIMIT_MAX/,
    )
    expect(() => loadEnv({ ...validEnv, WEBHOOK_RATE_LIMIT_WINDOW_SECONDS: '0' })).toThrow(
      /WEBHOOK_RATE_LIMIT_WINDOW_SECONDS/,
    )
    expect(() => loadEnv({ ...validEnv, REQUEST_BODY_LIMIT_BYTES: '10' })).toThrow(
      /REQUEST_BODY_LIMIT_BYTES/,
    )
  })

  it('rejects a short SESSION_SECRET', () => {
    expect(() => loadEnv({ ...validEnv, SESSION_SECRET: 'too-short' })).toThrow(/SESSION_SECRET/)
  })

  it('rejects an unknown NODE_ENV', () => {
    expect(() => loadEnv({ ...validEnv, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/)
  })

  it('rejects an invalid session TTL', () => {
    expect(() => loadEnv({ ...validEnv, SESSION_TTL_DAYS: '0' })).toThrow(/SESSION_TTL_DAYS/)
    expect(() => loadEnv({ ...validEnv, SESSION_TTL_DAYS: '366' })).toThrow(/SESSION_TTL_DAYS/)
  })

  it('rejects an invalid cookie name', () => {
    expect(() => loadEnv({ ...validEnv, SESSION_COOKIE_NAME: 'bad cookie name' })).toThrow(
      /SESSION_COOKIE_NAME/,
    )
  })

  it('requires secure cookies when SameSite is none', () => {
    expect(() =>
      loadEnv({ ...validEnv, SESSION_COOKIE_SAME_SITE: 'none' }),
    ).toThrow(/SESSION_COOKIE_SECURE/)
    expect(() =>
      loadEnv({ ...validEnv, SESSION_COOKIE_SAME_SITE: 'none', SESSION_COOKIE_SECURE: 'false' }),
    ).toThrow(/SESSION_COOKIE_SECURE/)
  })
})
