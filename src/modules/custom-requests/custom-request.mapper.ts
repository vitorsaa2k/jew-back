import { decimalToApi } from '../../shared/money/money.ts'
import type {
  CustomRequestAttachmentDto,
  CustomRequestAttachmentRecord,
  CustomRequestDto,
  CustomRequestRecord,
} from './custom-request.types.ts'

export function toAttachmentDto(
  customRequestId: string,
  attachment: CustomRequestAttachmentRecord,
): CustomRequestAttachmentDto {
  return {
    id: attachment.id,
    originalName: attachment.originalName,
    mimeType: attachment.mimeType,
    sizeBytes: attachment.sizeBytes,
    createdAt: attachment.createdAt,
    downloadUrl: `/api/v1/custom-requests/${customRequestId}/attachments/${attachment.id}`,
  }
}

export function toCustomRequestDto(request: CustomRequestRecord): CustomRequestDto {
  return {
    id: request.id,
    customer: request.customer,
    jewelryType: request.jewelryType,
    material: request.material,
    purity: request.purity,
    approximateWeightGrams: request.approximateWeightGrams
      ? decimalToApi(request.approximateWeightGrams, 4)
      : null,
    size: request.size,
    description: request.description,
    customizationRequirements: request.customizationRequirements,
    status: request.status,
    attachments: request.attachments.map((attachment) =>
      toAttachmentDto(request.id, attachment),
    ),
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  }
}
