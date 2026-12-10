import type { PrismaClient } from '../../generated/prisma/client.ts'
import type {
  CreateUserData,
  ListStaffParams,
  ListStaffResult,
  UpdateUserData,
  UserRecord,
  UserRepository,
} from './user.repository.ts'

export function createUserRepository(db: PrismaClient): UserRepository {
  return {
    findById(id) {
      return db.user.findUnique({ where: { id } })
    },

    findByEmail(email) {
      return db.user.findUnique({ where: { email } })
    },

    create(data: CreateUserData) {
      return db.user.create({ data })
    },

    update(id: string, data: UpdateUserData) {
      return db.user.update({ where: { id }, data })
    },

    async findStaff({
      skip,
      take,
      roles,
      isActive,
    }: ListStaffParams): Promise<ListStaffResult> {
      const where = {
        role: { in: roles },
        ...(isActive === undefined ? {} : { isActive }),
      }

      const [items, total] = await db.$transaction([
        db.user.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        db.user.count({ where }),
      ])

      return { items, total }
    },

    findFirstOwner() {
      return db.user.findFirst({ where: { role: 'OWNER' } })
    },

    findActiveByRoles(roles) {
      return db.user.findMany({
        where: { role: { in: roles }, isActive: true },
        orderBy: { createdAt: 'asc' },
      })
    },
  }
}

export type { UserRecord }
