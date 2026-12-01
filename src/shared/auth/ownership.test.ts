import { describe, expect, it } from 'vitest'
import { ForbiddenError } from '../errors/app-error.ts'
import type { AuthenticatedUser } from '../types/hono.ts'
import { assertOwnership } from './ownership.ts'
import { PERMISSIONS } from './permissions.ts'

const customer: AuthenticatedUser = {
  id: 'user-1',
  name: 'Customer',
  email: 'customer@example.com',
  role: 'CUSTOMER',
  isActive: true,
}

const manager: AuthenticatedUser = {
  ...customer,
  id: 'user-2',
  role: 'MANAGER',
}

describe('assertOwnership', () => {
  it('allows the owner of the resource', () => {
    expect(() => assertOwnership(customer, customer.id)).not.toThrow()
  })

  it('blocks another user without a bypass permission', () => {
    expect(() => assertOwnership(customer, 'user-3')).toThrow(ForbiddenError)
  })

  it('allows staff with the bypass permission', () => {
    expect(() =>
      assertOwnership(manager, customer.id, PERMISSIONS.ORDERS_MANAGE),
    ).not.toThrow()
  })

  it('blocks staff without the bypass permission', () => {
    expect(() =>
      assertOwnership(customer, manager.id, PERMISSIONS.ORDERS_MANAGE),
    ).toThrow(ForbiddenError)
  })
})
