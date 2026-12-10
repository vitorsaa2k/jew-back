import { randomUUID } from 'node:crypto'
import { Decimal } from '../shared/money/money.ts'
import type { ProductionTaskRepository } from '../modules/production/production-task.repository.ts'
import type {
  AddProductionAttachmentData,
  AssignProductionTaskData,
  CreateProductionTaskData,
  ProductionActivityListParams,
  ProductionActivityListResult,
  ProductionActivityRecord,
  ProductionAttachmentRecord,
  ProductionTaskListParams,
  ProductionTaskListResult,
  ProductionTaskProgress,
  ProductionTaskRecord,
  TransitionProductionTaskData,
  UpdateProductionTaskDetailsData,
} from '../modules/production/production-task.types.ts'
import type {
  InMemoryOrderRepository,
} from './phase5-fakes.ts'
import type { InMemoryUserRepository } from './fake-repositories.ts'

export class InMemoryProductionTaskRepository implements ProductionTaskRepository {
  readonly records: ProductionTaskRecord[] = []
  readonly activities: ProductionActivityRecord[] = []
  readonly attachmentRecords: ProductionAttachmentRecord[] = []

  constructor(
    private readonly orders: InMemoryOrderRepository,
    private readonly users: InMemoryUserRepository,
  ) {}

  private userSummary(userId: string | null) {
    if (!userId) {
      return null
    }

    const user = this.users.records.find((record) => record.id === userId)

    return user ? { id: user.id, name: user.name, email: user.email } : null
  }

  private hydrate(record: ProductionTaskRecord): ProductionTaskRecord {
    const order = this.orders.records.find((candidate) =>
      candidate.items.some((item) => item.id === record.orderItemId),
    )

    return {
      ...record,
      assignedTo: this.userSummary(record.assignedToUserId),
      orderItem: {
        ...record.orderItem,
        order: order
          ? {
              id: order.id,
              orderNumber: order.orderNumber,
              status: order.status,
              customer: { id: order.customer.id, name: order.customer.name },
            }
          : record.orderItem.order,
      },
      attachments: record.attachments.map((attachment) => ({ ...attachment })),
    }
  }

  private hydrateActivity(activity: ProductionActivityRecord): ProductionActivityRecord {
    return {
      ...activity,
      actor: this.userSummary(activity.actorUserId),
    }
  }

  async findById(id: string): Promise<ProductionTaskRecord | null> {
    const record = this.records.find((task) => task.id === id)
    return record ? this.hydrate(record) : null
  }

  async findMany(params: ProductionTaskListParams): Promise<ProductionTaskListResult> {
    let items = [...this.records]

    if (params.assignedToUserId) {
      items = items.filter((task) => task.assignedToUserId === params.assignedToUserId)
    }

    if (params.status) {
      items = items.filter((task) => task.status === params.status)
    }

    if (params.priority) {
      items = items.filter((task) => task.priority === params.priority)
    }

    if (params.orderId) {
      items = items.filter((task) => task.orderItem.order.id === params.orderId)
    }

    if (params.search) {
      const needle = params.search.toLowerCase()
      items = items.filter((task) => {
        const assigned = this.userSummary(task.assignedToUserId)

        return (
          task.orderItem.productName.toLowerCase().includes(needle) ||
          task.orderItem.order.orderNumber.toLowerCase().includes(needle) ||
          assigned?.name.toLowerCase().includes(needle) === true ||
          assigned?.email.toLowerCase().includes(needle) === true
        )
      })
    }

    if (params.dueFrom) {
      items = items.filter(
        (task) => task.dueDate !== null && task.dueDate >= params.dueFrom!,
      )
    }

    if (params.dueTo) {
      items = items.filter(
        (task) => task.dueDate !== null && task.dueDate <= params.dueTo!,
      )
    }

    items.sort((left, right) => {
      const leftDue = left.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER
      const rightDue = right.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER

      return leftDue - rightDue
    })

    return {
      items: items
        .slice(params.skip, params.skip + params.take)
        .map((task) => this.hydrate(task)),
      total: items.length,
    }
  }

  async createMissingForOrder(
    orderId: string,
    newTasks: CreateProductionTaskData[],
  ): Promise<number> {
    const order = this.orders.records.find((record) => record.id === orderId)

    if (!order) {
      return 0
    }

    let created = 0

    for (const task of newTasks) {
      if (this.records.some((record) => record.orderItemId === task.orderItemId)) {
        continue
      }

      const orderItem = order.items.find((item) => item.id === task.orderItemId)

      if (!orderItem) {
        continue
      }

      const now = new Date()
      const record: ProductionTaskRecord = {
        id: randomUUID(),
        orderItemId: orderItem.id,
        orderItem: {
          id: orderItem.id,
          productName: orderItem.productName,
          variantName: orderItem.variantName,
          quantity: orderItem.quantity,
          customization: orderItem.customization
            ? {
                size: orderItem.customization.size,
                notes: orderItem.customization.notes,
              }
            : null,
          order: {
            id: order.id,
            orderNumber: order.orderNumber,
            status: order.status,
            customer: { id: order.customer.id, name: order.customer.name },
          },
        },
        status: 'WAITING',
        priority: 'NORMAL',
        assignedToUserId: null,
        assignedTo: null,
        assignedAt: null,
        dueDate: null,
        productionInstructions: task.productionInstructions,
        estimatedWeightGrams: task.estimatedWeightGrams
          ? new Decimal(task.estimatedWeightGrams)
          : null,
        materialCode: task.materialCode,
        materialName: task.materialName,
        purityCode: task.purityCode,
        purityName: task.purityName,
        createdAt: now,
        updatedAt: now,
        attachments: [],
      }

      this.records.push(record)
      this.activities.push({
        id: randomUUID(),
        taskId: record.id,
        actorUserId: null,
        actor: null,
        type: 'TASK_CREATED',
        fromStatus: null,
        toStatus: null,
        description: task.activityDescription,
        createdAt: now,
      })
      created += 1
    }

    return created
  }

  async assign(id: string, data: AssignProductionTaskData): Promise<ProductionTaskRecord> {
    const record = this.records.find((task) => task.id === id)

    if (!record) {
      throw new Error(`Production task ${id} not found`)
    }

    record.assignedToUserId = data.employeeId
    record.assignedAt = data.occurredAt
    record.status = data.status
    record.updatedAt = data.occurredAt
    this.activities.push({
      id: randomUUID(),
      taskId: id,
      actorUserId: data.actorUserId,
      actor: null,
      type: data.activityType,
      fromStatus: null,
      toStatus: null,
      description: data.description,
      createdAt: data.occurredAt,
    })

    return this.hydrate(record)
  }

  async updateDetails(
    id: string,
    data: UpdateProductionTaskDetailsData,
  ): Promise<ProductionTaskRecord> {
    const record = this.records.find((task) => task.id === id)

    if (!record) {
      throw new Error(`Production task ${id} not found`)
    }

    if (data.priority !== undefined) {
      record.priority = data.priority
    }

    if (data.dueDate !== undefined) {
      record.dueDate = data.dueDate
    }

    if (data.productionInstructions !== undefined) {
      record.productionInstructions = data.productionInstructions
    }

    record.updatedAt = new Date()

    for (const activity of data.activities) {
      this.activities.push({
        id: randomUUID(),
        taskId: id,
        actorUserId: activity.actorUserId,
        actor: null,
        type: activity.type,
        fromStatus: activity.fromStatus ?? null,
        toStatus: activity.toStatus ?? null,
        description: activity.description,
        createdAt: activity.occurredAt ?? new Date(),
      })
    }

    return this.hydrate(record)
  }

  async transition(
    id: string,
    data: TransitionProductionTaskData,
  ): Promise<ProductionTaskRecord> {
    const record = this.records.find((task) => task.id === id)

    if (!record) {
      throw new Error(`Production task ${id} not found`)
    }

    const fromStatus = record.status
    record.status = data.status
    record.updatedAt = data.occurredAt
    this.activities.push({
      id: randomUUID(),
      taskId: id,
      actorUserId: data.actorUserId,
      actor: null,
      type: 'STATUS_CHANGED',
      fromStatus,
      toStatus: data.status,
      description: data.description,
      createdAt: data.occurredAt,
    })

    return this.hydrate(record)
  }

  async getProgressForOrder(orderId: string): Promise<ProductionTaskProgress> {
    const items = this.records.filter((task) => task.orderItem.order.id === orderId)

    return {
      total: items.length,
      completed: items.filter((task) => task.status === 'COMPLETED').length,
      started: items.filter((task) =>
        task.status === 'IN_PROGRESS' ||
        task.status === 'QUALITY_CHECK' ||
        task.status === 'COMPLETED',
      ).length,
    }
  }

  async addActivity(data: {
    taskId: string
    actorUserId: string | null
    type: ProductionActivityRecord['type']
    fromStatus?: ProductionActivityRecord['fromStatus']
    toStatus?: ProductionActivityRecord['toStatus']
    description: string | null
    occurredAt?: Date
  }): Promise<ProductionActivityRecord> {
    const activity: ProductionActivityRecord = {
      id: randomUUID(),
      taskId: data.taskId,
      actorUserId: data.actorUserId,
      actor: null,
      type: data.type,
      fromStatus: data.fromStatus ?? null,
      toStatus: data.toStatus ?? null,
      description: data.description,
      createdAt: data.occurredAt ?? new Date(),
    }

    this.activities.push(activity)
    return this.hydrateActivity(activity)
  }

  async findActivities(
    taskId: string,
    params: ProductionActivityListParams,
  ): Promise<ProductionActivityListResult> {
    const items = this.activities
      .filter((activity) => activity.taskId === taskId)
      .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())

    return {
      items: items
        .slice(params.skip, params.skip + params.take)
        .map((activity) => this.hydrateActivity(activity)),
      total: items.length,
    }
  }

  async addAttachment(
    data: AddProductionAttachmentData,
  ): Promise<ProductionAttachmentRecord> {
    const record = this.records.find((task) => task.id === data.taskId)

    if (!record) {
      throw new Error(`Production task ${data.taskId} not found`)
    }

    const attachment: ProductionAttachmentRecord = {
      id: randomUUID(),
      taskId: data.taskId,
      storageKey: data.storageKey,
      originalName: data.originalName,
      mimeType: data.mimeType,
      sizeBytes: data.sizeBytes,
      createdAt: new Date(),
    }

    record.attachments.push(attachment)
    this.attachmentRecords.push(attachment)
    this.activities.push({
      id: randomUUID(),
      taskId: data.taskId,
      actorUserId: data.actorUserId,
      actor: null,
      type: 'ATTACHMENT_ADDED',
      fromStatus: null,
      toStatus: null,
      description: data.description,
      createdAt: data.occurredAt,
    })

    return { ...attachment }
  }

  async findAttachment(
    taskId: string,
    attachmentId: string,
  ): Promise<ProductionAttachmentRecord | null> {
    return (
      this.attachmentRecords.find(
        (attachment) =>
          attachment.taskId === taskId && attachment.id === attachmentId,
      ) ?? null
    )
  }

  async countAttachments(taskId: string): Promise<number> {
    return this.attachmentRecords.filter(
      (attachment) => attachment.taskId === taskId,
    ).length
  }
}
