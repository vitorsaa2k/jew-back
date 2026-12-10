import type { Decimal } from '../../shared/money/money.ts'
import type {
  OrderStatus,
  ProductionActivityType,
  ProductionPriority,
  ProductionTaskStatus,
} from '../../generated/prisma/enums.ts'

export interface ProductionUserSummary {
  id: string
  name: string
  email: string
}

export interface ProductionOrderSummary {
  id: string
  orderNumber: string
  status: OrderStatus
  customerName: string
}

export interface ProductionOrderItemSummary {
  id: string
  productName: string
  variantName: string | null
  quantity: number
  size: string | null
  notes: string | null
}

export interface ProductionAttachmentRecord {
  id: string
  taskId: string
  storageKey: string
  originalName: string
  mimeType: string
  sizeBytes: number
  createdAt: Date
}

export interface ProductionTaskRecord {
  id: string
  orderItemId: string
  orderItem: {
    id: string
    productName: string
    variantName: string | null
    quantity: number
    customization: {
      size: string | null
      notes: string | null
    } | null
    order: {
      id: string
      orderNumber: string
      status: OrderStatus
      customer: { id: string; name: string }
    }
  }
  status: ProductionTaskStatus
  priority: ProductionPriority
  assignedToUserId: string | null
  assignedTo: ProductionUserSummary | null
  assignedAt: Date | null
  dueDate: Date | null
  productionInstructions: string | null
  estimatedWeightGrams: Decimal | null
  materialCode: string | null
  materialName: string | null
  purityCode: string | null
  purityName: string | null
  createdAt: Date
  updatedAt: Date
  attachments: ProductionAttachmentRecord[]
}

export interface ProductionActivityRecord {
  id: string
  taskId: string
  actorUserId: string | null
  actor: ProductionUserSummary | null
  type: ProductionActivityType
  fromStatus: ProductionTaskStatus | null
  toStatus: ProductionTaskStatus | null
  description: string | null
  createdAt: Date
}

export interface CreateProductionTaskData {
  orderItemId: string
  estimatedWeightGrams: string | null
  materialCode: string | null
  materialName: string | null
  purityCode: string | null
  purityName: string | null
  productionInstructions: string | null
  activityDescription: string
}

export interface AssignProductionTaskData {
  employeeId: string
  status: ProductionTaskStatus
  activityType: 'ASSIGNED' | 'REASSIGNED'
  description: string
  actorUserId: string
  occurredAt: Date
}

export interface UpdateProductionTaskDetailsData {
  priority?: ProductionPriority
  dueDate?: Date | null
  productionInstructions?: string | null
  activities: CreateProductionActivityData[]
}

export interface CreateProductionActivityData {
  actorUserId: string | null
  type: ProductionActivityType
  fromStatus?: ProductionTaskStatus | null
  toStatus?: ProductionTaskStatus | null
  description: string | null
  occurredAt?: Date
}

export interface TransitionProductionTaskData {
  status: ProductionTaskStatus
  description: string
  actorUserId: string
  occurredAt: Date
}

export interface AddProductionAttachmentData {
  taskId: string
  storageKey: string
  originalName: string
  mimeType: string
  sizeBytes: number
  actorUserId: string
  description: string
  occurredAt: Date
}

export interface ProductionTaskListParams {
  skip: number
  take: number
  assignedToUserId?: string
  status?: ProductionTaskStatus
  priority?: ProductionPriority
  orderId?: string
  search?: string
  dueFrom?: Date
  dueTo?: Date
}

export interface ProductionTaskListResult {
  items: ProductionTaskRecord[]
  total: number
}

export interface ProductionActivityListParams {
  skip: number
  take: number
}

export interface ProductionActivityListResult {
  items: ProductionActivityRecord[]
  total: number
}

export interface ProductionTaskProgress {
  total: number
  completed: number
  started: number
}

export interface ProductionTaskAttachmentDto {
  id: string
  originalName: string
  mimeType: string
  sizeBytes: number
  createdAt: Date
  downloadUrl: string
}

export interface ProductionTaskDto {
  id: string
  status: ProductionTaskStatus
  priority: ProductionPriority
  assignedEmployee: ProductionUserSummary | null
  assignedAt: Date | null
  dueDate: Date | null
  productionInstructions: string | null
  estimatedWeightGrams: string | null
  material: {
    code: string | null
    name: string | null
    purityCode: string | null
    purityName: string | null
  } | null
  order: ProductionOrderSummary
  orderItem: ProductionOrderItemSummary
  attachments: ProductionTaskAttachmentDto[]
  createdAt: Date
  updatedAt: Date
}

export interface ProductionActivityDto {
  id: string
  type: ProductionActivityType
  actor: ProductionUserSummary | null
  fromStatus: ProductionTaskStatus | null
  toStatus: ProductionTaskStatus | null
  description: string | null
  createdAt: Date
}

export interface ProductionPagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface ProductionTaskListDto {
  items: ProductionTaskDto[]
  pagination: ProductionPagination
}

export interface ProductionActivityListDto {
  items: ProductionActivityDto[]
  pagination: ProductionPagination
}

export interface ProductionTaskGenerator {
  ensureTasksForOrder(orderId: string): Promise<number>
  assertOrderReady(orderId: string): Promise<void>
}
