import { describe, expect, it } from 'vitest'
import { loginSchema, registerSchema } from './auth.schemas.ts'

describe('auth schemas', () => {
  it('trims registration names and accepts valid emails', () => {
    const result = registerSchema.safeParse({
      name: ' Alice ',
      email: 'ALICE@example.com',
      password: 'Password123',
    })

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.name).toBe('Alice')
    }
  })

  it('rejects role escalation and unknown fields on registration', () => {
    expect(
      registerSchema.safeParse({
        name: 'Mallory',
        email: 'mallory@example.com',
        password: 'Password123',
        role: 'OWNER',
      }).success,
    ).toBe(false)
  })

  it('rejects invalid registration input', () => {
    expect(
      registerSchema.safeParse({
        name: 'A',
        email: 'not-an-email',
        password: 'short',
      }).success,
    ).toBe(false)
  })

  it('validates login input', () => {
    expect(
      loginSchema.safeParse({ email: 'alice@example.com', password: 'Password123' }).success,
    ).toBe(true)
    expect(loginSchema.safeParse({ email: 'nope', password: '' }).success).toBe(false)
  })
})
