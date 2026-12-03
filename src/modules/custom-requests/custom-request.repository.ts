import type { CustomRequestStatus } from '../../generated/prisma/enums.ts'
import type {
  AddAttachmentData,
  CreateCustomRequestData,
  CustomRequestAttachmentRecord,
  CustomRequestListParams,
  CustomRequestListResult,
  CustomRequestRecord,
} from './custom-request.types.ts'

export interface CustomRequestRepository {
  findById(id: string): Promise<CustomRequestRecord | null>
  findMany(params: CustomRequestListParams): Promise<CustomRequestListResult>
  create(data: CreateCustomRequestData): Promise<CustomRequestRecord>
  updateStatus(id: string, status: CustomRequestStatus): Promise<CustomRequestRecord>
  addAttachment(data: AddAttachmentData): Promise<CustomRequestAttachmentRecord>
  findAttachment(
    customRequestId: string,
    attachmentId: string,
  ): Promise<CustomRequestAttachmentRecord | null>
  countAttachments(customRequestId: string): Promise<number>
}
