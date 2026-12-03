import { normalizeEmail } from '../../shared/utils/email.ts'
import { ConflictError, ForbiddenError, UnauthorizedError } from '../../shared/errors/app-error.ts'
import { isUniqueConstraintError } from '../../shared/database/prisma-errors.ts'
import type { SessionService } from './session.service.ts'
import { getDummyPasswordHash, hashPassword, verifyPassword } from './password.ts'
import type { UserRepository } from '../users/user.repository.ts'
import { toPublicUser } from '../users/user.mapper.ts'
import type { PublicUser } from '../users/user.types.ts'
import type { CustomerService } from '../customers/customer.service.ts'
import type { LoginInput, RegisterInput } from './auth.schemas.ts'

export interface AuthResult {
  user: PublicUser
  token: string
}

export interface AuthService {
  register(input: RegisterInput): Promise<AuthResult>
  login(input: LoginInput): Promise<AuthResult>
  logout(token: string | undefined): Promise<void>
}

export interface AuthServiceDeps {
  users: UserRepository
  sessions: SessionService
  customers: CustomerService
}

export function createAuthService({ users, sessions, customers }: AuthServiceDeps): AuthService {
  return {
    async register(input) {
      const email = normalizeEmail(input.email)
      const existing = await users.findByEmail(email)

      if (existing) {
        throw new ConflictError('Email is already registered')
      }

      const passwordHash = await hashPassword(input.password)
      let user

      try {
        user = await users.create({
          name: input.name.trim(),
          email,
          passwordHash,
          role: 'CUSTOMER',
        })
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new ConflictError('Email is already registered')
        }
        throw error
      }

      const publicUser = toPublicUser(user)
      await customers.ensureForUser(publicUser)
      const session = await sessions.create(user.id)

      return { user: publicUser, token: session.token }
    },

    async login(input) {
      const email = normalizeEmail(input.email)
      const user = await users.findByEmail(email)
      const passwordHash = user?.passwordHash ?? (await getDummyPasswordHash())
      const validPassword = await verifyPassword(passwordHash, input.password)

      if (!user || !validPassword) {
        throw new UnauthorizedError('Invalid email or password')
      }

      if (!user.isActive) {
        throw new ForbiddenError('Account is inactive')
      }

      const session = await sessions.create(user.id)

      return { user: toPublicUser(user), token: session.token }
    },

    async logout(token) {
      if (token) {
        await sessions.revoke(token)
      }
    },
  }
}
