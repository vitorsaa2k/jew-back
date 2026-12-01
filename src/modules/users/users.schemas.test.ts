import { describe, expect, it } from 'vitest'
import {
  createEmployeeSchema,
  employeeIdParamSchema,
  listEmployeesQuerySchema,
  updateEmployeeSchema,
} from './users.schemas.ts'

describe('employee schemas', () => {
  it('defaults new employees to the EMPLOYEE role', () => {
    const result = createEmployeeSchema.safeParse({
      name: 'New Hire',
      email: 'hire@example.com',
      password: 'Password123',
    })

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.role).toBe('EMPLOYEE')
    }
  })

  it('rejects owner creation through employee routes', () => {
    expect(
      createEmployeeSchema.safeParse({
        name: 'Owner',
        email: 'owner@example.com',
        password: 'Password123',
        role: 'OWNER',
      }).success,
    ).toBe(false)
  })

  it('rejects unknown fields and weak passwords', () => {
    expect(
      createEmployeeSchema.safeParse({
        name: 'New Hire',
        email: 'hire@example.com',
        password: 'short',
        isActive: true,
      }).success,
    ).toBe(false)
  })

  it('requires at least one update field', () => {
    expect(updateEmployeeSchema.safeParse({}).success).toBe(false)
    expect(updateEmployeeSchema.safeParse({ name: 'Renamed' }).success).toBe(true)
    expect(updateEmployeeSchema.safeParse({ isActive: false }).success).toBe(true)
  })

  it('applies list defaults and coerces query strings', () => {
    const defaults = listEmployeesQuerySchema.parse({})
    expect(defaults).toEqual({ page: 1, pageSize: 20 })

    const parsed = listEmployeesQuerySchema.parse({ page: '2', pageSize: '50', isActive: 'false' })
    expect(parsed).toEqual({ page: 2, pageSize: 50, isActive: false })
  })

  it('rejects invalid pagination and booleans', () => {
    expect(listEmployeesQuerySchema.safeParse({ page: '0' }).success).toBe(false)
    expect(listEmployeesQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false)
    expect(listEmployeesQuerySchema.safeParse({ isActive: 'yes' }).success).toBe(false)
  })

  it('requires a uuid employee id', () => {
    expect(employeeIdParamSchema.safeParse({ id: 'not-a-uuid' }).success).toBe(false)
    expect(
      employeeIdParamSchema.safeParse({ id: '3f1a8c62-2a9b-4a5e-9d0e-1b2c3d4e5f60' }).success,
    ).toBe(true)
  })
})
