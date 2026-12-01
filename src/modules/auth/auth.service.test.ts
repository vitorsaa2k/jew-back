import { describe, expect, it } from 'vitest'
import { ConflictError, ForbiddenError, UnauthorizedError } from '../../shared/errors/app-error.ts'
import { createTestContext, seedUser } from '../../test-utils/test-app.ts'

describe('auth service', () => {
  it('registers customers with a normalized email and hashed password', async () => {
    const { authService, users, sessions } = createTestContext()

    const result = await authService.register({
      name: ' Alice ',
      email: 'ALICE@Example.com',
      password: 'Password123',
    })

    expect(result.user.role).toBe('CUSTOMER')
    expect(result.user.email).toBe('alice@example.com')
    expect(result.user).not.toHaveProperty('passwordHash')
    expect(result.token).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(sessions.records).toHaveLength(1)

    const stored = users.records[0]
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$/)
    expect(stored?.passwordHash).not.toBe('Password123')
  })

  it('rejects duplicate customer emails', async () => {
    const { authService } = createTestContext()

    await authService.register({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123',
    })

    await expect(
      authService.register({
        name: 'Alice Again',
        email: 'ALICE@example.com',
        password: 'Password123',
      }),
    ).rejects.toBeInstanceOf(ConflictError)
  })

  it('logs in with valid credentials and creates a session', async () => {
    const { authService, sessions } = createTestContext()
    await authService.register({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123',
    })

    const result = await authService.login({
      email: 'ALICE@example.com',
      password: 'Password123',
    })

    expect(result.user.email).toBe('alice@example.com')
    expect(result.token).toBeTruthy()
    expect(sessions.records).toHaveLength(2)
  })

  it('rejects invalid credentials with a generic error', async () => {
    const { authService } = createTestContext()
    await authService.register({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123',
    })

    await expect(
      authService.login({ email: 'alice@example.com', password: 'WrongPassword' }),
    ).rejects.toBeInstanceOf(UnauthorizedError)

    await expect(
      authService.login({ email: 'unknown@example.com', password: 'Password123' }),
    ).rejects.toBeInstanceOf(UnauthorizedError)
  })

  it('rejects inactive accounts after password verification', async () => {
    const { authService, users } = createTestContext()
    await seedUser(users, {
      email: 'inactive@example.com',
      role: 'CUSTOMER',
      isActive: false,
    })

    await expect(
      authService.login({ email: 'inactive@example.com', password: 'Password123' }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('revokes the current session on logout', async () => {
    const { authService, sessionService } = createTestContext()
    const registered = await authService.register({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123',
    })

    await expect(sessionService.validate(registered.token)).resolves.not.toBeNull()

    await authService.logout(registered.token)

    await expect(sessionService.validate(registered.token)).resolves.toBeNull()
  })

  it('treats logout without a token as a no-op', async () => {
    const { authService } = createTestContext()

    await expect(authService.logout(undefined)).resolves.toBeUndefined()
  })
})
