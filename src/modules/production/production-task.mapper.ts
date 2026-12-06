import { decimalToApi } from '../../shared/money/money.ts'
import type {
  ProductionActivityDto,
  ProductionActivityRecord,
  ProductionTaskAttachmentDto,
  ProductionTaskDto,
  ProductionTaskRecord,
} from './production-task.types.ts'

export function toProductionTaskAttachmentDto(
  taskId: string,
  attachment: ProductionTaskRecord['attachments'][number],
): ProductionTaskAttachmentDto {
  return {
    id: attachment.id,
    originalName: attachment.originalName,
    mimeType: attachment.mimeType,
    sizeBytes: attachment.sizeBytes,
    createdAt: attachment.createdAt,
    downloadUrl: `/api/v1/production/tasks/${taskId}/attachments/${attachment.id}`,
  }
}

export function toProductionTaskDto(task: ProductionTaskRecord): ProductionTaskDto {
  return {
    id: task.id,
    status: task.status,
    priority: task.priority,
    assignedEmployee: task.assignedTo,
    assignedAt: task.assignedAt,
    dueDate: task.dueDate,
    productionInstructions: task.productionInstructions,
    estimatedWeightGrams: task.estimatedWeightGrams
      ? decimalToApi(task.estimatedWeightGrams, 4)
      : null,
    material:
      task.materialCode ||
      task.materialName ||
      task.purityCode ||
      task.purityName
        ? {
            code: task.materialCode,
            name: task.materialName,
            purityCode: task.purityCode,
            purityName: task.purityName,
          }
        : null,
    order: {
      id: task.orderItem.order.id,
      orderNumber: task.orderItem.order.orderNumber,
      status: task.orderItem.order.status,
      customerName: task.orderItem.order.customer.name,
    },
    orderItem: {
      id: task.orderItem.id,
      productName: task.orderItem.productName,
      variantName: task.orderItem.variantName,
      quantity: task.orderItem.quantity,
      size: task.orderItem.customization?.size ?? null,
      notes: task.orderItem.customization?.notes ?? null,
    },
    attachments: task.attachments.map((attachment) =>
      toProductionTaskAttachmentDto(task.id, attachment),
    ),
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  }
}

export function toProductionActivityDto(
  activity: ProductionActivityRecord,
): ProductionActivityDto {
  return {
    id: activity.id,
    type: activity.type,
    actor: activity.actor,
    fromStatus: activity.fromStatus,
    toStatus: activity.toStatus,
    description: activity.description,
    createdAt: activity.createdAt,
  }
}
