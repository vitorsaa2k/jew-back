import { describe, expect, it } from 'vitest'
import {
  InMemorySessionRepository,
  InMemoryUserRepository,
} from '../../test-utils/fake-repositories.ts'
import { createSessionService } from './session.service.ts'
import { hashSessionToken } from './session-token.ts'

const secret = 'test-session-secret-with-at-least-32-characters'

async function setup() {
  const users = new InMemoryUserRepository()
  const sessions = new InMemorySessionRepository()
  const user = await users.create({
    name: 'Test User',
    email: 'test@example.com',
    passwordHash: 'unused-in-this-test',
    role: 'CUSTOMER',
  })

  let now = new Date('2026-01-01T00:00:00.000Z')
  const service = createSessionService({
    users,
    sessions,
    now: () => now,
    ttlMs: 60_000,
    secret,
  })

  return {
    users,
    sessions,
    user,
    service,
    advance(ms: number) {
      now = new Date(now.getTime() + ms)
    },
  }
}

describe('session service', () => {
  it('stores only the hashed token', async () => {
    const { sessions, user, service } = await setup()
    const { token, expiresAt } = await service.create(user.id)
    const stored = sessions.records[0]

    expect(stored?.tokenHash).toBe(hashSessionToken(token, secret))
    expect(stored?.tokenHash).not.toBe(token)
    expect(stored?.userId).toBe(user.id)
    expect(stored?.expiresAt.getTime()).toBe(expiresAt.getTime())
  })

  it('validates a live session', async () => {
    const { sessions, user, service } = await setup()
    const { token } = await service.create(user.id)
    const context = await service.validate(token)

    expect(context?.sessionId).toBe(sessions.records[0]?.id)
    expect(context?.user.id).toBe(user.id)
    expect(context?.user.role).toBe('CUSTOMER')
  })

  it('deletes expired sessions', async () => {
    const { sessions, user, service, advance } = await setup()
    const { token } = await service.create(user.id)

    advance(60_001)

    await expect(service.validate(token)).resolves.toBeNull()
    expect(sessions.records).toHaveLength(0)
  })

  it('rejects sessions for inactive users and deletes them', async () => {
    const { sessions, users, user, service } = await setup()
    const { token } = await service.create(user.id)

    await users.update(user.id, { isActive: false })

    await expect(service.validate(token)).resolves.toBeNull()
    expect(sessions.records).toHaveLength(0)
  })

  it('revokes a single session', async () => {
    const { sessions, user, service } = await setup()
    const { token } = await service.create(user.id)

    await service.revoke(token)

    await expect(service.validate(token)).resolves.toBeNull()
    expect(sessions.records).toHaveLength(0)
  })

  it('revokes every session for a user', async () => {
    const { sessions, user, service } = await setup()
    await service.create(user.id)
    await service.create(user.id)

    await expect(service.revokeAllForUser(user.id)).resolves.toBe(2)
    expect(sessions.records).toHaveLength(0)
  })
})
