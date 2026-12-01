import { describe, expect, it } from 'vitest'
import { ConflictError } from '../../shared/errors/app-error.ts'
import { InMemoryUserRepository } from '../../test-utils/fake-repositories.ts'
import { createOwnerService } from './owner.service.ts'

describe('owner service', () => {
  it('creates the owner with a normalized email and hashed password', async () => {
    const users = new InMemoryUserRepository()
    const service = createOwnerService({ users })

    const owner = await service.createOwner({
      name: ' Store Owner ',
      email: 'OWNER@Example.com',
      password: 'Password123',
    })

    expect(owner.role).toBe('OWNER')
    expect(owner.email).toBe('owner@example.com')
    expect(owner.name).toBe('Store Owner')
    expect(owner).not.toHaveProperty('passwordHash')

    const stored = users.records[0]
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$/)
    expect(stored?.passwordHash).not.toBe('Password123')
  })

  it('refuses to create a second owner', async () => {
    const users = new InMemoryUserRepository()
    const service = createOwnerService({ users })

    await service.createOwner({
      name: 'Owner One',
      email: 'owner@example.com',
      password: 'Password123',
    })

    await expect(
      service.createOwner({
        name: 'Owner Two',
        email: 'owner-2@example.com',
        password: 'Password123',
      }),
    ).rejects.toBeInstanceOf(ConflictError)
  })

  it('refuses an email already used by another account', async () => {
    const users = new InMemoryUserRepository()
    await users.create({
      name: 'Customer',
      email: 'taken@example.com',
      passwordHash: 'hash',
      role: 'CUSTOMER',
    })
    const service = createOwnerService({ users })

    await expect(
      service.createOwner({
        name: 'Owner',
        email: 'TAKEN@example.com',
        password: 'Password123',
      }),
    ).rejects.toBeInstanceOf(ConflictError)
  })
})
