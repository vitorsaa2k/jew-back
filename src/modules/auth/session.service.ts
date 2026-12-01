import { env } from '../../config/env.ts'
import type { AuthenticatedUser } from '../../shared/types/hono.ts'
import { toAuthenticatedUser } from '../users/user.mapper.ts'
import type { UserRepository } from '../users/user.repository.ts'
import type { SessionRepository } from './session.repository.ts'
import { generateSessionToken, hashSessionToken } from './session-token.ts'

export interface SessionToken {
  token: string
  expiresAt: Date
}

export interface SessionContext {
  sessionId: string
  user: AuthenticatedUser
}

export interface SessionService {
  create(userId: string): Promise<SessionToken>
  validate(token: string): Promise<SessionContext | null>
  revoke(token: string): Promise<void>
  revokeAllForUser(userId: string): Promise<number>
}

export interface SessionServiceDeps {
  sessions: SessionRepository
  users: UserRepository
  now?: () => Date
  ttlMs?: number
  secret?: string
}

export function createSessionService({
  sessions,
  users,
  now = () => new Date(),
  ttlMs = env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  secret = env.SESSION_SECRET,
}: SessionServiceDeps): SessionService {
  return {
    async create(userId) {
      const token = generateSessionToken()
      const tokenHash = hashSessionToken(token, secret)
      const expiresAt = new Date(now().getTime() + ttlMs)

      await sessions.create({ tokenHash, userId, expiresAt })

      return { token, expiresAt }
    },

    async validate(token) {
      const tokenHash = hashSessionToken(token, secret)
      const session = await sessions.findByTokenHash(tokenHash)

      if (!session) {
        return null
      }

      if (session.expiresAt.getTime() <= now().getTime()) {
        await sessions.deleteByTokenHash(tokenHash)
        return null
      }

      const user = await users.findById(session.userId)

      if (!user || !user.isActive) {
        await sessions.deleteByTokenHash(tokenHash)
        return null
      }

      return {
        sessionId: session.id,
        user: toAuthenticatedUser(user),
      }
    },

    async revoke(token) {
      await sessions.deleteByTokenHash(hashSessionToken(token, secret))
    },

    revokeAllForUser(userId) {
      return sessions.deleteByUserId(userId)
    },
  }
}
