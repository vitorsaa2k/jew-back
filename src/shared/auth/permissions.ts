import type { Role } from '../../generated/prisma/enums.ts'

export const PERMISSIONS = {
  ACCOUNT_READ_OWN: 'account:read-own',
  ORDERS_CREATE_OWN: 'orders:create-own',
  ORDERS_READ_OWN: 'orders:read-own',
  QUOTATIONS_READ_OWN: 'quotations:read-own',
  CUSTOM_REQUESTS_CREATE_OWN: 'custom-requests:create-own',
  CUSTOM_REQUESTS_READ_OWN: 'custom-requests:read-own',
  CUSTOM_REQUESTS_MANAGE: 'custom-requests:manage',
  PRODUCTION_TASKS_READ_ASSIGNED: 'production-tasks:read-assigned',
  PRODUCTION_TASKS_UPDATE_ASSIGNED: 'production-tasks:update-assigned',
  PRODUCTION_NOTES_CREATE_ASSIGNED: 'production-notes:create-assigned',
  PRODUCTS_MANAGE: 'products:manage',
  MATERIALS_MANAGE: 'materials:manage',
  PRICING_MANAGE: 'pricing:manage',
  CUSTOMERS_MANAGE: 'customers:manage',
  ORDERS_MANAGE: 'orders:manage',
  QUOTATIONS_MANAGE: 'quotations:manage',
  PRODUCTION_MANAGE: 'production:manage',
  EMPLOYEES_MANAGE: 'employees:manage',
} as const

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

const ALL_PERMISSIONS = Object.values(PERMISSIONS) as Permission[]

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  OWNER: ALL_PERMISSIONS,
  MANAGER: [
    PERMISSIONS.ACCOUNT_READ_OWN,
    PERMISSIONS.PRODUCTS_MANAGE,
    PERMISSIONS.MATERIALS_MANAGE,
    PERMISSIONS.PRICING_MANAGE,
    PERMISSIONS.CUSTOMERS_MANAGE,
    PERMISSIONS.CUSTOM_REQUESTS_MANAGE,
    PERMISSIONS.ORDERS_MANAGE,
    PERMISSIONS.QUOTATIONS_MANAGE,
    PERMISSIONS.PRODUCTION_MANAGE,
    PERMISSIONS.EMPLOYEES_MANAGE,
  ],
  EMPLOYEE: [
    PERMISSIONS.ACCOUNT_READ_OWN,
    PERMISSIONS.PRODUCTION_TASKS_READ_ASSIGNED,
    PERMISSIONS.PRODUCTION_TASKS_UPDATE_ASSIGNED,
    PERMISSIONS.PRODUCTION_NOTES_CREATE_ASSIGNED,
  ],
  CUSTOMER: [
    PERMISSIONS.ACCOUNT_READ_OWN,
    PERMISSIONS.ORDERS_CREATE_OWN,
    PERMISSIONS.ORDERS_READ_OWN,
    PERMISSIONS.QUOTATIONS_READ_OWN,
    PERMISSIONS.CUSTOM_REQUESTS_CREATE_OWN,
    PERMISSIONS.CUSTOM_REQUESTS_READ_OWN,
  ],
}

export function getRolePermissions(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role]
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission)
}

export function hasAnyPermission(role: Role, permissions: readonly Permission[]): boolean {
  return permissions.some((permission) => hasPermission(role, permission))
}
