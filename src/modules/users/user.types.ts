import type { AuthenticatedUser } from '../../shared/types/hono.ts'
import type { StaffRole } from './user.repository.ts'

export interface PublicUser extends AuthenticatedUser {
  createdAt: Date
  updatedAt: Date
}

export interface EmployeeListQuery {
  page: number
  pageSize: number
  isActive?: boolean
}

export interface EmployeePagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface EmployeeListResult {
  items: PublicUser[]
  pagination: EmployeePagination
}

export interface CreateEmployeeInput {
  name: string
  email: string
  password: string
  role: StaffRole
}

export interface UpdateEmployeeInput {
  name?: string
  isActive?: boolean
}

export type { StaffRole }
