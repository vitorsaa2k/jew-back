import { describe, expect, it } from 'vitest'
import { buildSessionCookieConfig, getSessionCookieConfig } from './session-cookie.ts'

describe('session cookie configuration', () => {
  it('defaults to secure cookies in production', () => {
    const config = buildSessionCookieConfig({
      nodeEnv: 'production',
      ttlDays: 7,
      name: 'jew_session',
      sameSite: 'lax',
    })

    expect(config.secure).toBe(true)
    expect(config.sameSite).toBe('lax')
    expect(config.maxAge).toBe(7 * 24 * 60 * 60)
  })

  it('defaults to non-secure cookies outside production', () => {
    expect(
      buildSessionCookieConfig({
        nodeEnv: 'development',
        ttlDays: 1,
        name: 'jew_session',
        sameSite: 'lax',
      }).secure,
    ).toBe(false)

    expect(
      buildSessionCookieConfig({
        nodeEnv: 'test',
        ttlDays: 1,
        name: 'jew_session',
        sameSite: 'lax',
      }).secure,
    ).toBe(false)
  })

  it('honors the secure override and optional domain', () => {
    const config = buildSessionCookieConfig({
      nodeEnv: 'production',
      ttlDays: 30,
      name: 'custom_session',
      sameSite: 'strict',
      secureOverride: false,
      domain: 'example.com',
    })

    expect(config.secure).toBe(false)
    expect(config.sameSite).toBe('strict')
    expect(config.domain).toBe('example.com')
    expect(config.maxAge).toBe(30 * 24 * 60 * 60)
  })

  it('builds from the validated test environment', () => {
    const config = getSessionCookieConfig()

    expect(config.name).toBe('jew_session')
    expect(config.secure).toBe(false)
    expect(config.sameSite).toBe('lax')
  })
})
