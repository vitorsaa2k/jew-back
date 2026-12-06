import type { ProductionTaskStatus, Role } from '../../generated/prisma/enums.ts'
import { ConflictError, ForbiddenError } from '../../shared/errors/app-error.ts'

const MANAGER_TRANSITIONS: Record<ProductionTaskStatus, readonly ProductionTaskStatus[]> = {
  WAITING: [],
  ASSIGNED: ['IN_PROGRESS', 'BLOCKED'],
  IN_PROGRESS: ['QUALITY_CHECK', 'BLOCKED'],
  QUALITY_CHECK: ['COMPLETED', 'IN_PROGRESS', 'BLOCKED'],
  BLOCKED: ['IN_PROGRESS'],
  COMPLETED: [],
}

const EMPLOYEE_TRANSITIONS: Record<ProductionTaskStatus, readonly ProductionTaskStatus[]> = {
  WAITING: [],
  ASSIGNED: ['IN_PROGRESS', 'BLOCKED'],
  IN_PROGRESS: ['QUALITY_CHECK', 'BLOCKED'],
  QUALITY_CHECK: [],
  BLOCKED: ['IN_PROGRESS'],
  COMPLETED: [],
}

export function isProductionManager(role: Role): boolean {
  return role === 'OWNER' || role === 'MANAGER'
}

export function assertProductionTaskTransition(
  role: Role,
  from: ProductionTaskStatus,
  to: ProductionTaskStatus,
): void {
  const manager = isProductionManager(role)
  const allowed = manager ? MANAGER_TRANSITIONS[from] : EMPLOYEE_TRANSITIONS[from]

  if (!allowed.includes(to)) {
    if (!manager && MANAGER_TRANSITIONS[from].includes(to)) {
      throw new ForbiddenError('You do not have permission to make this production transition')
    }

    throw new ConflictError(`Invalid production task status transition: ${from} -> ${to}`)
  }
}
