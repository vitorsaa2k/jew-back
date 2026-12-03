import type { Decimal } from '../../shared/money/money.ts'
import type {
  CustomRequestStatus,
  QuotationStatus,
} from '../../generated/prisma/enums.ts'

export interface QuotationCustomerSummary {
  id: string
  name: string
  email: string
  phone: string | null
}

export interface QuotationMaterialSummary {
  id: string
  code: string
  name: string
}

export interface QuotationPuritySummary {
  id: string
  materialId: string
  code: string
  name: string
}

export interface QuotationCustomRequestSummary {
  id: string
  jewelryType: string
  status: CustomRequestStatus
}

export interface QuotationRecord {
  id: string
  customerId: string
  customer: QuotationCustomerSummary
  customRequestId: string | null
  customRequest: QuotationCustomRequestSummary | null
  status: QuotationStatus
  jewelryType: string | null
  description: string | null
  customizationRequirements: string | null
  materialId: string | null
  material: QuotationMaterialSummary | null
  purityId: string | null
  purity: QuotationPuritySummary | null
  weightGrams: Decimal | null
  currency: string
  materialCost: Decimal
  laborCost: Decimal
  additionalCosts: Decimal
  discount: Decimal
  manualAdjustment: Decimal
  finalPrice: Decimal
  estimatedDeliveryDays: number | null
  expiresAt: Date
  notes: string | null
  sentAt: Date | null
  acceptedAt: Date | null
  rejectedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export interface CreateQuotationData {
  customerId: string
  customRequestId?: string | null
  jewelryType?: string | null
  description?: string | null
  customizationRequirements?: string | null
  materialId?: string | null
  purityId?: string | null
  weightGrams?: string | null
  currency: string
  materialCost: string
  laborCost: string
  additionalCosts: string
  discount: string
  manualAdjustment: string
  finalPrice: string
  estimatedDeliveryDays?: number | null
  expiresAt: Date
  notes?: string | null
}

export interface UpdateQuotationData {
  jewelryType?: string | null
  description?: string | null
  customizationRequirements?: string | null
  materialId?: string | null
  purityId?: string | null
  weightGrams?: string | null
  materialCost?: string
  laborCost?: string
  additionalCosts?: string
  discount?: string
  manualAdjustment?: string
  finalPrice?: string
  estimatedDeliveryDays?: number | null
  expiresAt?: Date
  notes?: string | null
}

export interface UpdateQuotationStatusData {
  status: QuotationStatus
  sentAt?: Date
  acceptedAt?: Date
  rejectedAt?: Date
}

export interface QuotationListParams {
  skip: number
  take: number
  customerId?: string
  customRequestId?: string
  status?: QuotationStatus
}

export interface QuotationListResult {
  items: QuotationRecord[]
  total: number
}

export interface ExpireOverdueResult {
  count: number
  customRequestIds: string[]
}

export interface QuotationPriceBreakdownDto {
  currency: string
  materialCost: string
  laborCost: string
  additionalCosts: string
  discount: string
  manualAdjustment: string
  subtotal: string
  finalPrice: string
}

export interface QuotationDto {
  id: string
  customer: QuotationCustomerSummary
  customRequest: QuotationCustomRequestSummary | null
  status: QuotationStatus
  jewelryType: string | null
  description: string | null
  customizationRequirements: string | null
  material: QuotationMaterialSummary | null
  purity: QuotationPuritySummary | null
  weightGrams: string | null
  breakdown: QuotationPriceBreakdownDto
  estimatedDeliveryDays: number | null
  expiresAt: Date
  notes: string | null
  sentAt: Date | null
  acceptedAt: Date | null
  rejectedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export interface QuotationPagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface QuotationListDto {
  items: QuotationDto[]
  pagination: QuotationPagination
}
