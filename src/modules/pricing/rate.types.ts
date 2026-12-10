import type { Decimal } from '../../shared/money/money.ts'

export interface MetalRateRecord {
  id: string
  materialId: string
  material: {
    id: string
    code: string
    name: string
  }
  pricePerGram: Decimal
  currency: string
  source: string
  sourceRef: string | null
  recordedAt: Date
  isManual: boolean
  createdAt: Date
}

export interface CreateMetalRateInput {
  materialId: string
  pricePerGram: string
  currency: string
  source: string
  sourceRef?: string | null
  recordedAt: Date
  isManual?: boolean
}

export interface ListMetalRatesParams {
  skip: number
  take: number
  materialId?: string
  currency?: string
  from?: Date
  to?: Date
}

export interface ListMetalRatesResult {
  items: MetalRateRecord[]
  total: number
}

export interface MetalRatePagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface MetalRateDto {
  id: string
  materialId: string
  material: {
    id: string
    code: string
    name: string
  }
  pricePerGram: string
  currency: string
  source: string
  recordedAt: Date
  isManual: boolean
  createdAt: Date
}

export interface MetalRateListDto {
  items: MetalRateDto[]
  pagination: MetalRatePagination
}
