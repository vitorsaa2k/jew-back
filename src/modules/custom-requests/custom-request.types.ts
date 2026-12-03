import type { Decimal } from '../../shared/money/money.ts'
import type { CustomRequestStatus } from '../../generated/prisma/enums.ts'

export interface CustomRequestCustomerSummary {
  id: string
  name: string
  email: string
  phone: string | null
}

export interface CustomRequestMaterialSummary {
  id: string
  code: string
  name: string
}

export interface CustomRequestPuritySummary {
  id: string
  materialId: string
  code: string
  name: string
}

export interface CustomRequestAttachmentRecord {
  id: string
  customRequestId: string
  storageKey: string
  originalName: string
  mimeType: string
  sizeBytes: number
  createdAt: Date
}

export interface CustomRequestRecord {
  id: string
  customerId: string
  customer: CustomRequestCustomerSummary
  jewelryType: string
  materialId: string | null
  material: CustomRequestMaterialSummary | null
  purityId: string | null
  purity: CustomRequestPuritySummary | null
  approximateWeightGrams: Decimal | null
  size: string | null
  description: string
  customizationRequirements: string | null
  status: CustomRequestStatus
  createdAt: Date
  updatedAt: Date
  attachments: CustomRequestAttachmentRecord[]
}

export interface CreateCustomRequestData {
  customerId: string
  jewelryType: string
  materialId?: string | null
  purityId?: string | null
  approximateWeightGrams?: string | null
  size?: string | null
  description: string
  customizationRequirements?: string | null
}

export interface CustomRequestListParams {
  skip: number
  take: number
  customerId?: string
  status?: CustomRequestStatus
}

export interface CustomRequestListResult {
  items: CustomRequestRecord[]
  total: number
}

export interface AddAttachmentData {
  customRequestId: string
  storageKey: string
  originalName: string
  mimeType: string
  sizeBytes: number
}

export interface CustomRequestAttachmentDto {
  id: string
  originalName: string
  mimeType: string
  sizeBytes: number
  createdAt: Date
  downloadUrl: string
}

export interface CustomRequestDto {
  id: string
  customer: CustomRequestCustomerSummary
  jewelryType: string
  material: CustomRequestMaterialSummary | null
  purity: CustomRequestPuritySummary | null
  approximateWeightGrams: string | null
  size: string | null
  description: string
  customizationRequirements: string | null
  status: CustomRequestStatus
  attachments: CustomRequestAttachmentDto[]
  createdAt: Date
  updatedAt: Date
}

export interface CustomRequestPagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface CustomRequestListDto {
  items: CustomRequestDto[]
  pagination: CustomRequestPagination
}
