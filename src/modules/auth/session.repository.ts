import type { PrismaClient } from '../../generated/prisma/client.ts'

export interface SessionRecord {
  id: string
  tokenHash: string
  userId: string
  expiresAt: Date
  createdAt: Date
}

export interface CreateSessionData {
  tokenHash: string
  userId: string
  expiresAt: Date
}

export interface SessionRepository {
  create(data: CreateSessionData): Promise<SessionRecord>
  findByTokenHash(tokenHash: string): Promise<SessionRecord | null>
  deleteByTokenHash(tokenHash: string): Promise<void>
  deleteByUserId(userId: string): Promise<number>
}

export function createSessionRepository(db: PrismaClient): SessionRepository {
  return {
    create(data) {
      return db.session.create({ data })
    },

    findByTokenHash(tokenHash) {
      return db.session.findUnique({ where: { tokenHash } })
    },

    async deleteByTokenHash(tokenHash) {
      await db.session.deleteMany({ where: { tokenHash } })
    },

    async deleteByUserId(userId) {
      const result = await db.session.deleteMany({ where: { userId } })
      return result.count
    },
  }
}
