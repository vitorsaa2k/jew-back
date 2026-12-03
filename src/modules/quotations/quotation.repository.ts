import type {
  CreateQuotationData,
  ExpireOverdueResult,
  QuotationListParams,
  QuotationListResult,
  QuotationRecord,
  UpdateQuotationData,
  UpdateQuotationStatusData,
} from './quotation.types.ts'

export interface QuotationRepository {
  findById(id: string): Promise<QuotationRecord | null>
  findMany(params: QuotationListParams): Promise<QuotationListResult>
  create(data: CreateQuotationData): Promise<QuotationRecord>
  update(id: string, data: UpdateQuotationData): Promise<QuotationRecord>
  updateStatus(id: string, data: UpdateQuotationStatusData): Promise<QuotationRecord>
  countActiveByCustomRequest(customRequestId: string, excludeId?: string): Promise<number>
  expireOverdue(now: Date): Promise<ExpireOverdueResult>
}
