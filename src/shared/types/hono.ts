import type { Role } from '../../generated/prisma/enums.ts'

export interface AuthenticatedUser {
  id: string
  name: string
  email: string
  role: Role
  isActive: boolean
}

export type AppEnv = {
  Variables: {
    user: AuthenticatedUser
    optionalUser: AuthenticatedUser | undefined
    sessionId: string
    requestId: string
  }
}
