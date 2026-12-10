import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error.ts'
import { hasPermission, PERMISSIONS } from '../../shared/auth/permissions.ts'
import { prepareImageUpload } from '../../shared/storage/image-upload.ts'
import type { StorageAdapter } from '../../shared/storage/storage.ts'
import type { AuthenticatedUser } from '../../shared/types/hono.ts'
import type { ProductionTaskStatus } from '../../generated/prisma/enums.ts'
import type { OrderRepository } from '../orders/order.repository.ts'
import type { UserRepository } from '../users/user.repository.ts'
import {
  noopNotificationPublisher,
  type NotificationPublisher,
} from '../notifications/notification.types.ts'
import { toProductionActivityDto, toProductionTaskDto } from './production-task.mapper.ts'
import type { ProductionTaskRepository } from './production-task.repository.ts'
import { assertProductionTaskTransition } from './production-task-transitions.ts'
import type {
  AssignProductionTaskBody,
  CreateProductionActivityBody,
  EmployeeTaskListQuery,
  ProductionActivityListQuery,
  ProductionTaskListQuery,
  UpdateProductionTaskBody,
  UpdateProductionTaskStatusBody,
} from './production-task.schemas.ts'
import type {
  CreateProductionActivityData,
  ProductionActivityDto,
  ProductionActivityListDto,
  ProductionTaskAttachmentDto,
  ProductionTaskDto,
  ProductionTaskGenerator,
  ProductionTaskListDto,
  ProductionTaskRecord,
} from './production-task.types.ts'

const MAX_TASK_ATTACHMENTS = 10

export interface ProductionTaskService extends ProductionTaskGenerator {
  listAll(query: ProductionTaskListQuery): Promise<ProductionTaskListDto>
  listAssigned(actor: AuthenticatedUser, query: EmployeeTaskListQuery): Promise<ProductionTaskListDto>
  getById(actor: AuthenticatedUser, id: string): Promise<ProductionTaskDto>
  assign(
    actor: AuthenticatedUser,
    id: string,
    input: AssignProductionTaskBody,
  ): Promise<ProductionTaskDto>
  updateDetails(
    actor: AuthenticatedUser,
    id: string,
    input: UpdateProductionTaskBody,
  ): Promise<ProductionTaskDto>
  updateStatus(
    actor: AuthenticatedUser,
    id: string,
    input: UpdateProductionTaskStatusBody,
  ): Promise<ProductionTaskDto>
  addActivity(
    actor: AuthenticatedUser,
    id: string,
    input: CreateProductionActivityBody,
  ): Promise<ProductionActivityDto>
  listHistory(
    actor: AuthenticatedUser,
    id: string,
    query: ProductionActivityListQuery,
  ): Promise<ProductionActivityListDto>
  addAttachment(
    actor: AuthenticatedUser,
    id: string,
    file: File,
  ): Promise<ProductionTaskAttachmentDto>
  getAttachment(
    actor: AuthenticatedUser,
    id: string,
    attachmentId: string,
  ): Promise<{
    attachment: ProductionTaskRecord['attachments'][number]
    stream: ReadableStream<Uint8Array>
  }>
}

export interface ProductionTaskServiceDeps {
  tasks: ProductionTaskRepository
  orders: OrderRepository
  users: UserRepository
  storage: StorageAdapter
  notificationPublisher?: NotificationPublisher
  now?: () => Date
}

function isManager(actor: AuthenticatedUser): boolean {
  return hasPermission(actor.role, PERMISSIONS.PRODUCTION_MANAGE)
}

function assertManager(actor: AuthenticatedUser): void {
  if (!isManager(actor)) {
    throw new ForbiddenError('You do not have permission to manage production tasks')
  }
}

function pagination(page: number, pageSize: number, total: number) {
  return {
    page,
    pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
  }
}

export function createProductionTaskService({
  tasks,
  orders,
  users,
  storage,
  notificationPublisher = noopNotificationPublisher,
  now = () => new Date(),
}: ProductionTaskServiceDeps): ProductionTaskService {
  async function loadAuthorized(
    actor: AuthenticatedUser,
    id: string,
  ): Promise<ProductionTaskRecord> {
    const task = await tasks.findById(id)

    if (!task) {
      throw new NotFoundError('Production task not found')
    }

    if (isManager(actor)) {
      return task
    }

    if (task.assignedToUserId !== actor.id) {
      throw new NotFoundError('Production task not found')
    }

    return task
  }

  async function assertOrderOpen(task: ProductionTaskRecord): Promise<void> {
    const order = await orders.findById(task.orderItem.order.id)

    if (order && (order.status === 'CANCELLED' || order.status === 'DELIVERED')) {
      throw new ConflictError('Production tasks cannot change after the order is closed')
    }
  }

  async function syncOrderProgress(
    orderId: string,
    actor: AuthenticatedUser,
  ): Promise<{ started: boolean; ready: boolean }> {
    const unchanged = { started: false, ready: false }
    const order = await orders.findById(orderId)

    if (!order || (order.status !== 'CONFIRMED' && order.status !== 'IN_PRODUCTION')) {
      return unchanged
    }

    const progress = await tasks.getProgressForOrder(orderId)

    if (progress.total === 0) {
      return unchanged
    }

    if (progress.completed === progress.total) {
      let started = false

      if (order.status === 'CONFIRMED') {
        await orders.updateStatus(orderId, {
          status: 'IN_PRODUCTION',
          source: 'PRODUCTION',
          actorUserId: actor.id,
          reason: 'Production started',
        })
        started = true
      }

      await orders.updateStatus(orderId, {
        status: 'READY',
        source: 'PRODUCTION',
        actorUserId: actor.id,
        reason: 'All production tasks completed',
      })

      return { started, ready: true }
    }

    if (order.status === 'CONFIRMED' && progress.started > 0) {
      await orders.updateStatus(orderId, {
        status: 'IN_PRODUCTION',
        source: 'PRODUCTION',
        actorUserId: actor.id,
        reason: 'Production started',
      })

      return { started: true, ready: false }
    }

    return unchanged
  }

  return {
    async ensureTasksForOrder(orderId) {
      const order = await orders.findById(orderId)

      if (!order || (order.status !== 'CONFIRMED' && order.status !== 'IN_PRODUCTION')) {
        return 0
      }

      return tasks.createMissingForOrder(
        order.id,
        order.items.map((item) => ({
          orderItemId: item.id,
          estimatedWeightGrams: item.snapshot?.weightGrams
            ? item.snapshot.weightGrams.mul(item.quantity).toFixed(4)
            : null,
          materialCode: item.snapshot?.materialCode ?? null,
          materialName: item.snapshot?.materialName ?? null,
          purityCode: item.snapshot?.purityCode ?? null,
          purityName: item.snapshot?.purityName ?? null,
          productionInstructions:
            item.customization?.notes ?? order.notes ?? null,
          activityDescription: `Task generated for order ${order.orderNumber}`,
        })),
      )
    },

    async assertOrderReady(orderId) {
      const progress = await tasks.getProgressForOrder(orderId)

      if (progress.total > 0 && progress.completed < progress.total) {
        throw new ConflictError(
          'All production tasks must be completed before the order is ready',
        )
      }
    },

    async listAll(query) {
      const { items, total } = await tasks.findMany({
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        status: query.status,
        priority: query.priority,
        assignedToUserId: query.assignedToUserId,
        orderId: query.orderId,
        search: query.search,
        dueFrom: query.dueFrom,
        dueTo: query.dueTo,
      })

      return {
        items: items.map(toProductionTaskDto),
        pagination: pagination(query.page, query.pageSize, total),
      }
    },

    async listAssigned(actor, query) {
      const { items, total } = await tasks.findMany({
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        assignedToUserId: actor.id,
        status: query.status,
        priority: query.priority,
      })

      return {
        items: items.map(toProductionTaskDto),
        pagination: pagination(query.page, query.pageSize, total),
      }
    },

    async getById(actor, id) {
      return toProductionTaskDto(await loadAuthorized(actor, id))
    },

    async assign(actor, id, input) {
      assertManager(actor)

      const task = await tasks.findById(id)

      if (!task) {
        throw new NotFoundError('Production task not found')
      }

      if (task.status === 'COMPLETED') {
        throw new ConflictError('Completed production tasks cannot be reassigned')
      }

      await assertOrderOpen(task)

      const employee = await users.findById(input.employeeId)

      if (!employee || employee.role !== 'EMPLOYEE' || !employee.isActive) {
        throw new ValidationError('Selected user is not an active employee')
      }

      if (task.assignedToUserId === employee.id) {
        return toProductionTaskDto(task)
      }

      const timestamp = now()
      const updated = await tasks.assign(id, {
        employeeId: employee.id,
        status: task.status === 'WAITING' ? 'ASSIGNED' : task.status,
        activityType: task.assignedToUserId ? 'REASSIGNED' : 'ASSIGNED',
        description: task.assignedToUserId
          ? `Reassigned to ${employee.name}`
          : `Assigned to ${employee.name}`,
        actorUserId: actor.id,
        occurredAt: timestamp,
      })

      await notificationPublisher.publish({
        type: 'PRODUCTION_ASSIGNED',
        taskId: updated.id,
        employeeId: employee.id,
        orderNumber: updated.orderItem.order.orderNumber,
        itemName: updated.orderItem.variantName ?? updated.orderItem.productName,
        assignedAt: updated.assignedAt ?? timestamp,
      })

      return toProductionTaskDto(updated)
    },

    async updateDetails(actor, id, input) {
      assertManager(actor)

      const task = await tasks.findById(id)

      if (!task) {
        throw new NotFoundError('Production task not found')
      }

      if (task.status === 'COMPLETED') {
        throw new ConflictError('Completed production tasks cannot be edited')
      }

      await assertOrderOpen(task)

      const timestamp = now()
      const activities: CreateProductionActivityData[] = []
      const dueDateChanged =
        input.dueDate !== undefined &&
        (input.dueDate === null
          ? task.dueDate !== null
          : task.dueDate?.getTime() !== input.dueDate.getTime())

      if (input.priority !== undefined && input.priority !== task.priority) {
        activities.push({
          actorUserId: actor.id,
          type: 'PRIORITY_CHANGED',
          description: `Priority changed from ${task.priority} to ${input.priority}`,
          occurredAt: timestamp,
        })
      }

      if (dueDateChanged) {
        activities.push({
          actorUserId: actor.id,
          type: 'DUE_DATE_CHANGED',
          description: input.dueDate
            ? `Due date changed to ${input.dueDate.toISOString()}`
            : 'Due date removed',
          occurredAt: timestamp,
        })
      }

      if (
        input.productionInstructions !== undefined &&
        input.productionInstructions !== task.productionInstructions
      ) {
        activities.push({
          actorUserId: actor.id,
          type: 'INSTRUCTIONS_UPDATED',
          description: 'Production instructions updated',
          occurredAt: timestamp,
        })
      }

      if (activities.length === 0) {
        return toProductionTaskDto(task)
      }

      const updated = await tasks.updateDetails(id, {
        ...(input.priority === undefined ? {} : { priority: input.priority }),
        ...(input.dueDate === undefined ? {} : { dueDate: input.dueDate }),
        ...(input.productionInstructions === undefined
          ? {}
          : { productionInstructions: input.productionInstructions }),
        activities,
      })

      return toProductionTaskDto(updated)
    },

    async updateStatus(actor, id, input) {
      const task = await loadAuthorized(actor, id)
      const nextStatus = input.status as ProductionTaskStatus

      if (task.status === nextStatus) {
        return toProductionTaskDto(task)
      }

      await assertOrderOpen(task)
      assertProductionTaskTransition(actor.role, task.status, nextStatus)

      await tasks.transition(id, {
        status: nextStatus,
        description:
          input.note ?? `Status changed from ${task.status} to ${nextStatus}`,
        actorUserId: actor.id,
        occurredAt: now(),
      })

      const progress = await syncOrderProgress(task.orderItem.order.id, actor)
      const order = task.orderItem.order
      const itemName = task.orderItem.variantName ?? task.orderItem.productName

      if (nextStatus === 'COMPLETED') {
        await notificationPublisher.publish({
          type: 'PRODUCTION_COMPLETED',
          orderId: order.id,
          orderNumber: order.orderNumber,
          customerId: order.customer.id,
          taskId: task.id,
          itemName,
        })
      }

      if (progress.started) {
        await notificationPublisher.publish({
          type: 'PRODUCTION_STARTED',
          orderId: order.id,
          orderNumber: order.orderNumber,
          customerId: order.customer.id,
        })
      }

      if (progress.ready) {
        await notificationPublisher.publish({
          type: 'ORDER_READY',
          orderId: order.id,
          orderNumber: order.orderNumber,
          customerId: order.customer.id,
        })
      }

      const refreshed = await tasks.findById(id)

      if (!refreshed) {
        throw new Error(`Production task ${id} not found after status change`)
      }

      return toProductionTaskDto(refreshed)
    },

    async addActivity(actor, id, input) {
      const task = await loadAuthorized(actor, id)

      await assertOrderOpen(task)

      const activity = await tasks.addActivity({
        taskId: task.id,
        actorUserId: actor.id,
        type: input.type === 'PROBLEM' ? 'PROBLEM_REPORTED' : 'NOTE_ADDED',
        description: input.description,
        occurredAt: now(),
      })

      if (activity.type === 'PROBLEM_REPORTED') {
        await notificationPublisher.publish({
          type: 'PRODUCTION_PROBLEM',
          taskId: task.id,
          activityId: activity.id,
          orderId: task.orderItem.order.id,
          orderNumber: task.orderItem.order.orderNumber,
          customerId: task.orderItem.order.customer.id,
          itemName: task.orderItem.variantName ?? task.orderItem.productName,
          description: input.description,
        })
      }

      return toProductionActivityDto(activity)
    },

    async listHistory(actor, id, query) {
      const task = await loadAuthorized(actor, id)
      const { items, total } = await tasks.findActivities(task.id, {
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      })

      return {
        items: items.map(toProductionActivityDto),
        pagination: pagination(query.page, query.pageSize, total),
      }
    },

    async addAttachment(actor, id, file) {
      const task = await loadAuthorized(actor, id)

      if (task.status === 'COMPLETED') {
        throw new ConflictError('Attachments cannot be added to a completed task')
      }

      await assertOrderOpen(task)

      if ((await tasks.countAttachments(task.id)) >= MAX_TASK_ATTACHMENTS) {
        throw new ConflictError(
          `A production task can have at most ${MAX_TASK_ATTACHMENTS} attachments`,
        )
      }

      const prepared = await prepareImageUpload(file)
      const stored = await storage.put({
        data: prepared.data,
        extension: prepared.extension,
      })

      try {
        const attachment = await tasks.addAttachment({
          taskId: task.id,
          storageKey: stored.key,
          originalName: prepared.originalName,
          mimeType: prepared.mimeType,
          sizeBytes: prepared.sizeBytes,
          actorUserId: actor.id,
          description: `Attachment added: ${prepared.originalName}`,
          occurredAt: now(),
        })

        return {
          id: attachment.id,
          originalName: attachment.originalName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
          createdAt: attachment.createdAt,
          downloadUrl: `/api/v1/production/tasks/${task.id}/attachments/${attachment.id}`,
        }
      } catch (error) {
        await storage.delete(stored.key).catch(() => undefined)
        throw error
      }
    },

    async getAttachment(actor, id, attachmentId) {
      const task = await loadAuthorized(actor, id)
      const attachment = await tasks.findAttachment(task.id, attachmentId)

      if (!attachment) {
        throw new NotFoundError('Attachment not found')
      }

      const stream = await storage.get(attachment.storageKey)

      if (!stream) {
        throw new NotFoundError('Attachment file not found')
      }

      return { attachment, stream }
    },
  }
}
