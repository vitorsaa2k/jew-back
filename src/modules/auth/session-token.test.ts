import { describe, expect, it } from 'vitest'
import { generateSessionToken, hashSessionToken } from './session-token.ts'

const secret = 'test-session-secret-with-at-least-32-characters'

describe('session tokens', () => {
  it('generates URL-safe random tokens', () => {
    const first = generateSessionToken()
    const second = generateSessionToken()

    expect(first).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(second).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(first).not.toBe(second)
  })

  it('hashes tokens deterministically with HMAC-SHA256', () => {
    const token = generateSessionToken()
    const first = hashSessionToken(token, secret)
    const second = hashSessionToken(token, secret)

    expect(first).toBe(second)
    expect(first).toMatch(/^[0-9a-f]{64}$/)
    expect(first).not.toBe(token)
  })

  it('produces different hashes for different secrets', () => {
    const token = generateSessionToken()

    expect(hashSessionToken(token, secret)).not.toBe(hashSessionToken(token, `${secret}-other`))
  })
})
