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
