import { ConflictError } from '../../shared/errors/app-error.ts'
import { isUniqueConstraintError } from '../../shared/database/prisma-errors.ts'
import { normalizeEmail } from '../../shared/utils/email.ts'
import { hashPassword } from '../auth/password.ts'
import { toPublicUser } from './user.mapper.ts'
import type { UserRepository } from './user.repository.ts'
import type { PublicUser } from './user.types.ts'

export interface CreateOwnerInput {
  name: string
  email: string
  password: string
}

export interface OwnerService {
  createOwner(input: CreateOwnerInput): Promise<PublicUser>
}

export interface OwnerServiceDeps {
  users: UserRepository
}

export function createOwnerService({ users }: OwnerServiceDeps): OwnerService {
  return {
    async createOwner(input) {
      const existingOwner = await users.findFirstOwner()

      if (existingOwner) {
        throw new ConflictError('An owner account already exists')
      }

      const email = normalizeEmail(input.email)
      const existingEmail = await users.findByEmail(email)

      if (existingEmail) {
        throw new ConflictError('Email is already registered')
      }

      const passwordHash = await hashPassword(input.password)

      try {
        const user = await users.create({
          name: input.name.trim(),
          email,
          passwordHash,
          role: 'OWNER',
        })

        return toPublicUser(user)
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new ConflictError('An owner account or email already exists')
        }
        throw error
      }
    },
  }
}
