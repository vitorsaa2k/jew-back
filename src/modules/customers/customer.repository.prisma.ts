import type { PrismaClient } from '../../generated/prisma/client.ts'
import type { CustomerRepository } from './customer.repository.ts'
import type {
  CreateCustomerData,
  CustomerListParams,
  CustomerListResult,
  UpdateCustomerData,
} from './customer.types.ts'

export function createCustomerRepository(db: PrismaClient): CustomerRepository {
  return {
    findById(id) {
      return db.customer.findUnique({ where: { id } })
    },

    findByUserId(userId) {
      return db.customer.findUnique({ where: { userId } })
    },

    findByEmail(email) {
      return db.customer.findUnique({ where: { email } })
    },

    async findMany({ skip, take, search }: CustomerListParams): Promise<CustomerListResult> {
      const where = search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { email: { contains: search, mode: 'insensitive' as const } },
              { phone: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}

      const [items, total] = await db.$transaction([
        db.customer.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        db.customer.count({ where }),
      ])

      return { items, total }
    },

    create(data: CreateCustomerData) {
      return db.customer.create({ data })
    },

    update(id: string, data: UpdateCustomerData) {
      return db.customer.update({ where: { id }, data })
    },

    linkUser(id: string, userId: string) {
      return db.customer.update({ where: { id }, data: { userId } })
    },
  }
}
