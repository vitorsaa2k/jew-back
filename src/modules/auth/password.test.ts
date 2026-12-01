import { describe, expect, it } from 'vitest'
import { getDummyPasswordHash, hashPassword, verifyPassword } from './password.ts'

describe('password hashing', () => {
  it('hashes passwords with Argon2id', async () => {
    const hash = await hashPassword('Password123')

    expect(hash).toMatch(/^\$argon2id\$/)
    expect(hash).not.toBe('Password123')
  })

  it('verifies the correct password', async () => {
    const hash = await hashPassword('Password123')

    await expect(verifyPassword(hash, 'Password123')).resolves.toBe(true)
    await expect(verifyPassword(hash, 'WrongPassword')).resolves.toBe(false)
  })

  it('rejects malformed hashes without throwing', async () => {
    await expect(verifyPassword('not-a-hash', 'Password123')).resolves.toBe(false)
  })

  it('provides a reusable dummy hash for unknown accounts', async () => {
    const first = await getDummyPasswordHash()
    const second = await getDummyPasswordHash()

    expect(first).toBe(second)
    expect(first).toMatch(/^\$argon2id\$/)
  })
})
