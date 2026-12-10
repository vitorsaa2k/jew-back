import type { Prisma, PrismaClient } from '../../generated/prisma/client.ts'
import type { ProductionTaskRepository } from './production-task.repository.ts'
import type {
  AddProductionAttachmentData,
  AssignProductionTaskData,
  CreateProductionTaskData,
  ProductionActivityListParams,
  ProductionActivityListResult,
  ProductionTaskListParams,
  ProductionTaskListResult,
  ProductionTaskProgress,
  TransitionProductionTaskData,
  UpdateProductionTaskDetailsData,
} from './production-task.types.ts'

const productionTaskInclude = {
  orderItem: {
    select: {
      id: true,
      productName: true,
      variantName: true,
      quantity: true,
      customization: {
        select: { size: true, notes: true },
      },
      order: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
          customer: { select: { id: true, name: true } },
        },
      },
    },
  },
  assignedTo: {
    select: { id: true, name: true, email: true },
  },
  attachments: {
    orderBy: { createdAt: 'asc' as const },
  },
} as const

const productionActivityInclude = {
  actor: {
    select: { id: true, name: true, email: true },
  },
} as const

export function createProductionTaskRepository(db: PrismaClient): ProductionTaskRepository {
  function findById(id: string) {
    return db.productionTask.findUnique({
      where: { id },
      include: productionTaskInclude,
    })
  }

  return {
    findById,

    async findMany({
      skip,
      take,
      assignedToUserId,
      status,
      priority,
      orderId,
      search,
      dueFrom,
      dueTo,
    }: ProductionTaskListParams): Promise<ProductionTaskListResult> {
      const where: Prisma.ProductionTaskWhereInput = {
        ...(assignedToUserId ? { assignedToUserId } : {}),
        ...(status ? { status } : {}),
        ...(priority ? { priority } : {}),
        ...(orderId ? { orderItem: { orderId } } : {}),
        ...(dueFrom || dueTo
          ? {
              dueDate: {
                ...(dueFrom ? { gte: dueFrom } : {}),
                ...(dueTo ? { lte: dueTo } : {}),
              },
            }
          : {}),
        ...(search
          ? {
              OR: [
                { orderItem: { productName: { contains: search, mode: 'insensitive' } } },
                {
                  orderItem: {
                    order: {
                      orderNumber: { contains: search, mode: 'insensitive' },
                    },
                  },
                },
                { assignedTo: { name: { contains: search, mode: 'insensitive' } } },
                { assignedTo: { email: { contains: search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      }

      const [items, total] = await db.$transaction([
        db.productionTask.findMany({
          where,
          include: productionTaskInclude,
          orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
          skip,
          take,
        }),
        db.productionTask.count({ where }),
      ])

      return { items, total }
    },

    async createMissingForOrder(orderId: string, tasks: CreateProductionTaskData[]) {
      if (tasks.length === 0) {
        return 0
      }

      return db.$transaction(async (tx) => {
        const existing = await tx.productionTask.findMany({
          where: { orderItem: { orderId } },
          select: { orderItemId: true },
        })
        const existingIds = new Set(existing.map((task) => task.orderItemId))
        const missing = tasks.filter((task) => !existingIds.has(task.orderItemId))

        for (const task of missing) {
          await tx.productionTask.create({
            data: {
              orderItemId: task.orderItemId,
              estimatedWeightGrams: task.estimatedWeightGrams,
              materialCode: task.materialCode,
              materialName: task.materialName,
              purityCode: task.purityCode,
              purityName: task.purityName,
              productionInstructions: task.productionInstructions,
              activities: {
                create: {
                  type: 'TASK_CREATED',
                  description: task.activityDescription,
                },
              },
            },
          })
        }

        return missing.length
      })
    },

    async assign(id: string, data: AssignProductionTaskData) {
      return db.$transaction(async (tx) => {
        const current = await tx.productionTask.findUnique({
          where: { id },
          select: { assignedToUserId: true },
        })

        if (!current) {
          throw new Error(`Production task ${id} not found`)
        }

        await tx.productionTask.update({
          where: { id },
          data: {
            assignedToUserId: data.employeeId,
            assignedAt: data.occurredAt,
            status: data.status,
          },
        })

        await tx.productionActivity.create({
          data: {
            taskId: id,
            actorUserId: data.actorUserId,
            type: data.activityType,
            description: data.description,
            createdAt: data.occurredAt,
          },
        })

        const updated = await tx.productionTask.findUnique({
          where: { id },
          include: productionTaskInclude,
        })

        if (!updated) {
          throw new Error(`Production task ${id} not found after assignment`)
        }

        return updated
      })
    },

    async updateDetails(id: string, data: UpdateProductionTaskDetailsData) {
      return db.$transaction(async (tx) => {
        await tx.productionTask.update({
          where: { id },
          data: {
            ...(data.priority === undefined ? {} : { priority: data.priority }),
            ...(data.dueDate === undefined ? {} : { dueDate: data.dueDate }),
            ...(data.productionInstructions === undefined
              ? {}
              : { productionInstructions: data.productionInstructions }),
          },
        })

        if (data.activities.length > 0) {
          await tx.productionActivity.createMany({
            data: data.activities.map((activity) => ({
              taskId: id,
              actorUserId: activity.actorUserId,
              type: activity.type,
              fromStatus: activity.fromStatus ?? null,
              toStatus: activity.toStatus ?? null,
              description: activity.description,
              ...(activity.occurredAt ? { createdAt: activity.occurredAt } : {}),
            })),
          })
        }

        const updated = await tx.productionTask.findUnique({
          where: { id },
          include: productionTaskInclude,
        })

        if (!updated) {
          throw new Error(`Production task ${id} not found after update`)
        }

        return updated
      })
    },

    async transition(id: string, data: TransitionProductionTaskData) {
      return db.$transaction(async (tx) => {
        const current = await tx.productionTask.findUnique({
          where: { id },
          select: { status: true },
        })

        if (!current) {
          throw new Error(`Production task ${id} not found`)
        }

        await tx.productionTask.update({
          where: { id },
          data: { status: data.status },
        })

        await tx.productionActivity.create({
          data: {
            taskId: id,
            actorUserId: data.actorUserId,
            type: 'STATUS_CHANGED',
            fromStatus: current.status,
            toStatus: data.status,
            description: data.description,
            createdAt: data.occurredAt,
          },
        })

        const updated = await tx.productionTask.findUnique({
          where: { id },
          include: productionTaskInclude,
        })

        if (!updated) {
          throw new Error(`Production task ${id} not found after transition`)
        }

        return updated
      })
    },

    async getProgressForOrder(orderId: string): Promise<ProductionTaskProgress> {
      const where: Prisma.ProductionTaskWhereInput = {
        orderItem: { orderId },
      }
      const [total, completed, started] = await db.$transaction([
        db.productionTask.count({ where }),
        db.productionTask.count({ where: { ...where, status: 'COMPLETED' } }),
        db.productionTask.count({
          where: {
            ...where,
            status: { in: ['IN_PROGRESS', 'QUALITY_CHECK', 'COMPLETED'] },
          },
        }),
      ])

      return { total, completed, started }
    },

    async addActivity(data) {
      return db.productionActivity.create({
        data: {
          taskId: data.taskId,
          actorUserId: data.actorUserId,
          type: data.type,
          fromStatus: data.fromStatus ?? null,
          toStatus: data.toStatus ?? null,
          description: data.description,
          ...(data.occurredAt ? { createdAt: data.occurredAt } : {}),
        },
        include: productionActivityInclude,
      })
    },

    async findActivities(
      taskId: string,
      { skip, take }: ProductionActivityListParams,
    ): Promise<ProductionActivityListResult> {
      const [items, total] = await db.$transaction([
        db.productionActivity.findMany({
          where: { taskId },
          include: productionActivityInclude,
          orderBy: { createdAt: 'asc' },
          skip,
          take,
        }),
        db.productionActivity.count({ where: { taskId } }),
      ])

      return { items, total }
    },

    async addAttachment(data: AddProductionAttachmentData) {
      return db.$transaction(async (tx) => {
        const attachment = await tx.productionAttachment.create({
          data: {
            taskId: data.taskId,
            storageKey: data.storageKey,
            originalName: data.originalName,
            mimeType: data.mimeType,
            sizeBytes: data.sizeBytes,
          },
        })

        await tx.productionActivity.create({
          data: {
            taskId: data.taskId,
            actorUserId: data.actorUserId,
            type: 'ATTACHMENT_ADDED',
            description: data.description,
            createdAt: data.occurredAt,
          },
        })

        return attachment
      })
    },

    findAttachment(taskId, attachmentId) {
      return db.productionAttachment.findFirst({
        where: { id: attachmentId, taskId },
      })
    },

    countAttachments(taskId) {
      return db.productionAttachment.count({ where: { taskId } })
    },
  }
}
