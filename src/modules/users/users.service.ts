import type { Role } from '../../generated/prisma/enums.ts'
import { ConflictError, ForbiddenError, NotFoundError } from '../../shared/errors/app-error.ts'
import { isUniqueConstraintError } from '../../shared/database/prisma-errors.ts'
import { normalizeEmail } from '../../shared/utils/email.ts'
import { hasPermission, PERMISSIONS } from '../../shared/auth/permissions.ts'
import type { AuthenticatedUser } from '../../shared/types/hono.ts'
import { hashPassword } from '../auth/password.ts'
import type { SessionService } from '../auth/session.service.ts'
import { toPublicUser } from './user.mapper.ts'
import type { UserRepository } from './user.repository.ts'
import type {
  CreateEmployeeInput,
  EmployeeListQuery,
  EmployeeListResult,
  PublicUser,
  StaffRole,
  UpdateEmployeeInput,
} from './user.types.ts'

export interface UsersService {
  createEmployee(actor: AuthenticatedUser, input: CreateEmployeeInput): Promise<PublicUser>
  listEmployees(actor: AuthenticatedUser, query: EmployeeListQuery): Promise<EmployeeListResult>
  updateEmployee(
    actor: AuthenticatedUser,
    employeeId: string,
    input: UpdateEmployeeInput,
  ): Promise<PublicUser>
}

export interface UsersServiceDeps {
  users: UserRepository
  sessions: SessionService
}

function assertCanManageEmployees(actor: AuthenticatedUser): void {
  if (!hasPermission(actor.role, PERMISSIONS.EMPLOYEES_MANAGE)) {
    throw new ForbiddenError('You do not have permission to manage employees')
  }
}

function canCreateRole(actorRole: Role, targetRole: StaffRole): boolean {
  if (actorRole === 'OWNER') {
    return true
  }

  return actorRole === 'MANAGER' && targetRole === 'EMPLOYEE'
}

function canManageRole(actorRole: Role, targetRole: Role): boolean {
  if (targetRole !== 'MANAGER' && targetRole !== 'EMPLOYEE') {
    return false
  }

  if (actorRole === 'OWNER') {
    return true
  }

  return actorRole === 'MANAGER' && targetRole === 'EMPLOYEE'
}

export function createUsersService({ users, sessions }: UsersServiceDeps): UsersService {
  return {
    async createEmployee(actor, input) {
      assertCanManageEmployees(actor)

      if (!canCreateRole(actor.role, input.role)) {
        throw new ForbiddenError('You cannot create an account with this role')
      }

      const email = normalizeEmail(input.email)
      const existing = await users.findByEmail(email)

      if (existing) {
        throw new ConflictError('Email is already registered')
      }

      const passwordHash = await hashPassword(input.password)

      try {
        const user = await users.create({
          name: input.name.trim(),
          email,
          passwordHash,
          role: input.role,
        })

        return toPublicUser(user)
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new ConflictError('Email is already registered')
        }
        throw error
      }
    },

    async listEmployees(actor, query) {
      assertCanManageEmployees(actor)

      let roles: Role[]

      if (actor.role === 'OWNER') {
        roles = ['MANAGER', 'EMPLOYEE']
      } else if (actor.role === 'MANAGER') {
        roles = ['EMPLOYEE']
      } else {
        throw new ForbiddenError('You do not have permission to view employees')
      }

      const skip = (query.page - 1) * query.pageSize
      const { items, total } = await users.findStaff({
        skip,
        take: query.pageSize,
        roles,
        isActive: query.isActive,
      })

      return {
        items: items.map(toPublicUser),
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
        },
      }
    },

    async updateEmployee(actor, employeeId, input) {
      assertCanManageEmployees(actor)

      if (actor.id === employeeId && input.isActive === false) {
        throw new ForbiddenError('You cannot deactivate your own account')
      }

      const target = await users.findById(employeeId)

      if (!target || (target.role !== 'MANAGER' && target.role !== 'EMPLOYEE')) {
        throw new NotFoundError('Employee not found')
      }

      if (!canManageRole(actor.role, target.role)) {
        throw new ForbiddenError('You cannot manage this employee account')
      }

      const updated = await users.update(employeeId, input)

      if (input.isActive === false) {
        await sessions.revokeAllForUser(employeeId)
      }

      return toPublicUser(updated)
    },
  }
}
