import type { AuthenticatedUser } from '../../shared/types/hono.ts'
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error.ts'
import { isUniqueConstraintError } from '../../shared/database/prisma-errors.ts'
import { normalizeEmail } from '../../shared/utils/email.ts'
import { toCustomerDto } from './customer.mapper.ts'
import type { CustomerRepository } from './customer.repository.ts'
import type {
  CreateCustomerBody,
  CustomerListQuery,
  UpdateCustomerBody,
  UpdateSelfCustomerBody,
} from './customer.schemas.ts'
import type {
  CustomerDto,
  CustomerListDto,
  CustomerRecord,
  UpdateCustomerData,
} from './customer.types.ts'
import type { UserRepository } from '../users/user.repository.ts'

export interface CustomerService {
  ensureForUser(user: AuthenticatedUser): Promise<CustomerRecord>
  getSelf(user: AuthenticatedUser): Promise<CustomerDto>
  updateSelf(user: AuthenticatedUser, input: UpdateSelfCustomerBody): Promise<CustomerDto>
  list(query: CustomerListQuery): Promise<CustomerListDto>
  getById(id: string): Promise<CustomerDto>
  create(input: CreateCustomerBody): Promise<CustomerDto>
  update(id: string, input: UpdateCustomerBody): Promise<CustomerDto>
}

export interface CustomerServiceDeps {
  customers: CustomerRepository
  users: UserRepository
}

function assertCustomerUser(user: AuthenticatedUser): void {
  if (user.role !== 'CUSTOMER') {
    throw new ForbiddenError('Customer profile is only available to customer accounts')
  }
}

function translateWriteError(error: unknown): never {
  if (isUniqueConstraintError(error)) {
    throw new ConflictError('Customer email is already registered')
  }

  throw error
}

export function createCustomerService({
  customers,
  users,
}: CustomerServiceDeps): CustomerService {
  async function ensureForUser(user: AuthenticatedUser): Promise<CustomerRecord> {
    assertCustomerUser(user)

    const byUser = await customers.findByUserId(user.id)

    if (byUser) {
      return byUser
    }

    const email = normalizeEmail(user.email)
    const byEmail = await customers.findByEmail(email)

    if (byEmail) {
      if (byEmail.userId && byEmail.userId !== user.id) {
        throw new ConflictError('Customer email is already linked to another account')
      }

      return byEmail.userId ? byEmail : customers.linkUser(byEmail.id, user.id)
    }

    try {
      return await customers.create({
        userId: user.id,
        name: user.name,
        email,
      })
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        const linked = await customers.findByUserId(user.id)

        if (linked) {
          return linked
        }

        const existing = await customers.findByEmail(email)

        if (existing) {
          return existing.userId ? existing : customers.linkUser(existing.id, user.id)
        }
      }

      throw error
    }
  }

  return {
    ensureForUser,

    async getSelf(user) {
      return toCustomerDto(await ensureForUser(user))
    },

    async updateSelf(user, input) {
      const customer = await ensureForUser(user)

      return toCustomerDto(await customers.update(customer.id, input))
    },

    async list(query) {
      const skip = (query.page - 1) * query.pageSize
      const { items, total } = await customers.findMany({
        skip,
        take: query.pageSize,
        search: query.search,
      })

      return {
        items: items.map(toCustomerDto),
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
        },
      }
    },

    async getById(id) {
      const customer = await customers.findById(id)

      if (!customer) {
        throw new NotFoundError('Customer not found')
      }

      return toCustomerDto(customer)
    },

    async create(input) {
      const email = normalizeEmail(input.email)
      const existing = await customers.findByEmail(email)

      if (existing) {
        throw new ConflictError('Customer email is already registered')
      }

      const user = await users.findByEmail(email)

      if (user && user.role !== 'CUSTOMER') {
        throw new ConflictError('Email belongs to a staff account')
      }

      if (user) {
        const linked = await customers.findByUserId(user.id)

        if (linked) {
          throw new ConflictError('Customer profile already exists for this account')
        }
      }

      try {
        const customer = await customers.create({
          ...input,
          email,
          userId: user?.id ?? null,
        })

        return toCustomerDto(customer)
      } catch (error) {
        translateWriteError(error)
      }
    },

    async update(id, input) {
      const existing = await customers.findById(id)

      if (!existing) {
        throw new NotFoundError('Customer not found')
      }

      const data: UpdateCustomerData = { ...input }

      if (input.email !== undefined) {
        if (existing.userId) {
          throw new ValidationError('Email is managed by the linked customer account')
        }

        const email = normalizeEmail(input.email)
        const duplicate = await customers.findByEmail(email)

        if (duplicate && duplicate.id !== existing.id) {
          throw new ConflictError('Customer email is already registered')
        }

        const user = await users.findByEmail(email)

        if (user && user.role !== 'CUSTOMER') {
          throw new ConflictError('Email belongs to a staff account')
        }

        data.email = email
        data.userId = user?.id ?? null
      }

      try {
        return toCustomerDto(await customers.update(id, data))
      } catch (error) {
        translateWriteError(error)
      }
    },
  }
}
