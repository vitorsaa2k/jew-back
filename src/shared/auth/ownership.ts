import type { Permission } from './permissions.ts'
import { hasPermission } from './permissions.ts'
import { ForbiddenError } from '../errors/app-error.ts'
import type { AuthenticatedUser } from '../types/hono.ts'

export function assertOwnership(
  user: AuthenticatedUser,
  ownerUserId: string,
  bypassPermission?: Permission,
): void {
  if (user.id === ownerUserId) {
    return
  }

  if (bypassPermission && hasPermission(user.role, bypassPermission)) {
    return
  }

  throw new ForbiddenError('You do not have access to this resource')
}
