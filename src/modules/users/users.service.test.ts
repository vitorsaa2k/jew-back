import { describe, expect, it } from 'vitest'
import { ConflictError, ForbiddenError, NotFoundError } from '../../shared/errors/app-error.ts'
import { createTestContext, seedUser } from '../../test-utils/test-app.ts'

async function setup() {
  const context = createTestContext()
  const owner = await seedUser(context.users, {
    email: 'owner@example.com',
    role: 'OWNER',
  })
  const manager = await seedUser(context.users, {
    email: 'manager@example.com',
    role: 'MANAGER',
  })
  const employee = await seedUser(context.users, {
    email: 'employee@example.com',
    role: 'EMPLOYEE',
  })
  const customer = await seedUser(context.users, {
    email: 'customer@example.com',
    role: 'CUSTOMER',
  })

  return { ...context, owner, manager, employee, customer }
}

describe('users service', () => {
  it('lets a manager create employees with normalized emails and hashed passwords', async () => {
    const { usersService, manager, users } = await setup()

    const created = await usersService.createEmployee(manager, {
      name: ' New Hire ',
      email: 'NEWHIRE@Example.com',
      password: 'Password123',
      role: 'EMPLOYEE',
    })

    expect(created.role).toBe('EMPLOYEE')
    expect(created.email).toBe('newhire@example.com')
    expect(created.name).toBe('New Hire')
    expect(created).not.toHaveProperty('passwordHash')

    const stored = users.records.find((user) => user.id === created.id)
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$/)
    expect(stored?.passwordHash).not.toBe('Password123')
  })

  it('blocks managers from creating managers', async () => {
    const { usersService, manager } = await setup()

    await expect(
      usersService.createEmployee(manager, {
        name: 'New Manager',
        email: 'newmanager@example.com',
        password: 'Password123',
        role: 'MANAGER',
      }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('lets the owner create managers', async () => {
    const { usersService, owner } = await setup()

    const created = await usersService.createEmployee(owner, {
      name: 'New Manager',
      email: 'newmanager@example.com',
      password: 'Password123',
      role: 'MANAGER',
    })

    expect(created.role).toBe('MANAGER')
  })

  it('blocks employees and customers from creating accounts', async () => {
    const { usersService, employee, customer } = await setup()
    const input = {
      name: 'Sneaky User',
      email: 'sneaky@example.com',
      password: 'Password123',
      role: 'EMPLOYEE' as const,
    }

    await expect(usersService.createEmployee(employee, input)).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(usersService.createEmployee(customer, input)).rejects.toBeInstanceOf(
      ForbiddenError,
    )
  })

  it('rejects duplicate employee emails', async () => {
    const { usersService, manager } = await setup()

    await expect(
      usersService.createEmployee(manager, {
        name: 'Duplicate',
        email: 'EMPLOYEE@example.com',
        password: 'Password123',
        role: 'EMPLOYEE',
      }),
    ).rejects.toBeInstanceOf(ConflictError)
  })

  it('scopes employee lists by actor role', async () => {
    const { usersService, owner, manager } = await setup()

    const ownerList = await usersService.listEmployees(owner, { page: 1, pageSize: 20 })
    expect(ownerList.pagination.total).toBe(2)
    expect(ownerList.items.map((user) => user.role).sort()).toEqual(['EMPLOYEE', 'MANAGER'])

    const managerList = await usersService.listEmployees(manager, { page: 1, pageSize: 20 })
    expect(managerList.pagination.total).toBe(1)
    expect(managerList.items.map((user) => user.role)).toEqual(['EMPLOYEE'])
  })

  it('paginates employee lists', async () => {
    const { usersService, owner } = await setup()

    for (let index = 0; index < 3; index += 1) {
      await usersService.createEmployee(owner, {
        name: `Employee ${index}`,
        email: `employee-${index}@example.com`,
        password: 'Password123',
        role: 'EMPLOYEE',
      })
    }

    const firstPage = await usersService.listEmployees(owner, { page: 1, pageSize: 2 })
    expect(firstPage.items).toHaveLength(2)
    expect(firstPage.pagination.total).toBe(5)
    expect(firstPage.pagination.totalPages).toBe(3)

    const lastPage = await usersService.listEmployees(owner, { page: 3, pageSize: 2 })
    expect(lastPage.items).toHaveLength(1)
  })

  it('filters employees by active state', async () => {
    const { usersService, owner, employee } = await setup()

    await usersService.updateEmployee(owner, employee.id, { isActive: false })

    const active = await usersService.listEmployees(owner, {
      page: 1,
      pageSize: 20,
      isActive: true,
    })
    expect(active.items.map((user) => user.id)).not.toContain(employee.id)

    const inactive = await usersService.listEmployees(owner, {
      page: 1,
      pageSize: 20,
      isActive: false,
    })
    expect(inactive.items.map((user) => user.id)).toEqual([employee.id])
  })

  it('blocks managers from managing manager accounts', async () => {
    const { usersService, manager, users } = await setup()
    const otherManager = await seedUser(users, {
      email: 'manager-2@example.com',
      role: 'MANAGER',
    })

    await expect(
      usersService.updateEmployee(manager, otherManager.id, { name: 'Renamed' }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('hides non-staff accounts behind not found', async () => {
    const { usersService, owner, customer } = await setup()

    await expect(
      usersService.updateEmployee(owner, customer.id, { name: 'Renamed' }),
    ).rejects.toBeInstanceOf(NotFoundError)
  })

  it('blocks self-deactivation', async () => {
    const { usersService, owner } = await setup()

    await expect(
      usersService.updateEmployee(owner, owner.id, { isActive: false }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('revokes all sessions when an employee is deactivated', async () => {
    const { usersService, owner, employee, sessionService, sessions } = await setup()
    const first = await sessionService.create(employee.id)
    const second = await sessionService.create(employee.id)

    const updated = await usersService.updateEmployee(owner, employee.id, { isActive: false })

    expect(updated.isActive).toBe(false)
    await expect(sessionService.validate(first.token)).resolves.toBeNull()
    await expect(sessionService.validate(second.token)).resolves.toBeNull()
    expect(sessions.records).toHaveLength(0)
  })

  it('does not revoke sessions when only the name changes', async () => {
    const { usersService, owner, employee, sessionService } = await setup()
    const session = await sessionService.create(employee.id)

    await usersService.updateEmployee(owner, employee.id, { name: 'Renamed Employee' })

    await expect(sessionService.validate(session.token)).resolves.not.toBeNull()
  })
})
