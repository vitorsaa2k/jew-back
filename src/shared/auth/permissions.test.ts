import { describe, expect, it } from 'vitest'
import {
  getRolePermissions,
  hasAnyPermission,
  hasPermission,
  PERMISSIONS,
} from './permissions.ts'

describe('role permissions', () => {
  it('gives the owner every permission', () => {
    const allPermissions = Object.values(PERMISSIONS)

    expect(getRolePermissions('OWNER')).toHaveLength(allPermissions.length)

    for (const permission of allPermissions) {
      expect(hasPermission('OWNER', permission)).toBe(true)
    }
  })

  it('lets managers manage business domains and employees', () => {
    expect(hasPermission('MANAGER', PERMISSIONS.PRODUCTS_MANAGE)).toBe(true)
    expect(hasPermission('MANAGER', PERMISSIONS.MATERIALS_MANAGE)).toBe(true)
    expect(hasPermission('MANAGER', PERMISSIONS.PRICING_MANAGE)).toBe(true)
    expect(hasPermission('MANAGER', PERMISSIONS.CUSTOMERS_MANAGE)).toBe(true)
    expect(hasPermission('MANAGER', PERMISSIONS.ORDERS_MANAGE)).toBe(true)
    expect(hasPermission('MANAGER', PERMISSIONS.QUOTATIONS_MANAGE)).toBe(true)
    expect(hasPermission('MANAGER', PERMISSIONS.PRODUCTION_MANAGE)).toBe(true)
    expect(hasPermission('MANAGER', PERMISSIONS.EMPLOYEES_MANAGE)).toBe(true)
    expect(hasPermission('MANAGER', PERMISSIONS.ORDERS_CREATE_OWN)).toBe(false)
  })

  it('restricts employees to their own account and assigned production work', () => {
    expect(hasPermission('EMPLOYEE', PERMISSIONS.ACCOUNT_READ_OWN)).toBe(true)
    expect(hasPermission('EMPLOYEE', PERMISSIONS.PRODUCTION_TASKS_READ_ASSIGNED)).toBe(true)
    expect(hasPermission('EMPLOYEE', PERMISSIONS.PRODUCTION_TASKS_UPDATE_ASSIGNED)).toBe(true)
    expect(hasPermission('EMPLOYEE', PERMISSIONS.PRODUCTION_NOTES_CREATE_ASSIGNED)).toBe(true)
    expect(hasPermission('EMPLOYEE', PERMISSIONS.PRODUCTS_MANAGE)).toBe(false)
    expect(hasPermission('EMPLOYEE', PERMISSIONS.EMPLOYEES_MANAGE)).toBe(false)
  })

  it('restricts customers to their own account and shopping actions', () => {
    expect(hasPermission('CUSTOMER', PERMISSIONS.ACCOUNT_READ_OWN)).toBe(true)
    expect(hasPermission('CUSTOMER', PERMISSIONS.ORDERS_CREATE_OWN)).toBe(true)
    expect(hasPermission('CUSTOMER', PERMISSIONS.ORDERS_READ_OWN)).toBe(true)
    expect(hasPermission('CUSTOMER', PERMISSIONS.QUOTATIONS_READ_OWN)).toBe(true)
    expect(hasPermission('CUSTOMER', PERMISSIONS.CUSTOM_REQUESTS_CREATE_OWN)).toBe(true)
    expect(hasPermission('CUSTOMER', PERMISSIONS.EMPLOYEES_MANAGE)).toBe(false)
    expect(hasPermission('CUSTOMER', PERMISSIONS.ORDERS_MANAGE)).toBe(false)
  })

  it('checks any-of permission sets', () => {
    expect(
      hasAnyPermission('CUSTOMER', [PERMISSIONS.EMPLOYEES_MANAGE, PERMISSIONS.ORDERS_CREATE_OWN]),
    ).toBe(true)
    expect(
      hasAnyPermission('CUSTOMER', [PERMISSIONS.EMPLOYEES_MANAGE, PERMISSIONS.PRODUCTS_MANAGE]),
    ).toBe(false)
  })
})
