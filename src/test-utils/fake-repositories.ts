import { randomUUID } from 'node:crypto'
import type {
  CreateSessionData,
  SessionRecord,
  SessionRepository,
} from '../modules/auth/session.repository.ts'
import type {
  CreateUserData,
  ListStaffParams,
  ListStaffResult,
  UpdateUserData,
  UserRecord,
  UserRepository,
} from '../modules/users/user.repository.ts'

export class InMemoryUserRepository implements UserRepository {
  readonly records: UserRecord[] = []

  constructor(initial: UserRecord[] = []) {
    this.records.push(...initial)
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.records.find((user) => user.id === id) ?? null
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.records.find((user) => user.email === email) ?? null
  }

  async create(data: CreateUserData): Promise<UserRecord> {
    const now = new Date()
    const user: UserRecord = {
      id: randomUUID(),
      name: data.name,
      email: data.email,
      passwordHash: data.passwordHash,
      role: data.role,
      isActive: data.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    }

    this.records.push(user)
    return user
  }

  async update(id: string, data: UpdateUserData): Promise<UserRecord> {
    const user = this.records.find((record) => record.id === id)

    if (!user) {
      throw new Error(`User ${id} not found`)
    }

    if (data.name !== undefined) {
      user.name = data.name
    }

    if (data.isActive !== undefined) {
      user.isActive = data.isActive
    }

    user.updatedAt = new Date()
    return user
  }

  async findStaff({ skip, take, roles, isActive }: ListStaffParams): Promise<ListStaffResult> {
    let items = this.records.filter((user) => roles.includes(user.role))

    if (isActive !== undefined) {
      items = items.filter((user) => user.isActive === isActive)
    }

    return {
      items: items.slice(skip, skip + take),
      total: items.length,
    }
  }

  async findFirstOwner(): Promise<UserRecord | null> {
    return this.records.find((user) => user.role === 'OWNER') ?? null
  }

  async findActiveByRoles(roles: UserRecord['role'][]): Promise<UserRecord[]> {
    return this.records.filter((user) => user.isActive && roles.includes(user.role))
  }
}

export class InMemorySessionRepository implements SessionRepository {
  readonly records: SessionRecord[] = []

  async create(data: CreateSessionData): Promise<SessionRecord> {
    const session: SessionRecord = {
      id: randomUUID(),
      tokenHash: data.tokenHash,
      userId: data.userId,
      expiresAt: data.expiresAt,
      createdAt: new Date(),
    }

    this.records.push(session)
    return session
  }

  async findByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    return this.records.find((session) => session.tokenHash === tokenHash) ?? null
  }

  async deleteByTokenHash(tokenHash: string): Promise<void> {
    const index = this.records.findIndex((session) => session.tokenHash === tokenHash)

    if (index >= 0) {
      this.records.splice(index, 1)
    }
  }

  async deleteByUserId(userId: string): Promise<number> {
    let removed = 0

    for (let index = this.records.length - 1; index >= 0; index -= 1) {
      if (this.records[index]?.userId === userId) {
        this.records.splice(index, 1)
        removed += 1
      }
    }

    return removed
  }
}
