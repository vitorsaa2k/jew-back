import type { Role } from '../../generated/prisma/enums.ts'

export type StaffRole = Extract<Role, 'MANAGER' | 'EMPLOYEE'>

export interface UserRecord {
  id: string
  name: string
  email: string
  passwordHash: string
  role: Role
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

export interface CreateUserData {
  name: string
  email: string
  passwordHash: string
  role: Role
  isActive?: boolean
}

export interface UpdateUserData {
  name?: string
  isActive?: boolean
}

export interface ListStaffParams {
  skip: number
  take: number
  roles: Role[]
  isActive?: boolean
}

export interface ListStaffResult {
  items: UserRecord[]
  total: number
}

export interface UserRepository {
  findById(id: string): Promise<UserRecord | null>
  findByEmail(email: string): Promise<UserRecord | null>
  create(data: CreateUserData): Promise<UserRecord>
  update(id: string, data: UpdateUserData): Promise<UserRecord>
  findStaff(params: ListStaffParams): Promise<ListStaffResult>
  findActiveByRoles(roles: Role[]): Promise<UserRecord[]>
  findFirstOwner(): Promise<UserRecord | null>
}
