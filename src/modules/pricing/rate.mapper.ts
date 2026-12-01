import { decimalToApi } from '../../shared/money/money.ts'
import type { MetalRateDto, MetalRateRecord } from './rate.types.ts'

export function toMetalRateDto(rate: MetalRateRecord): MetalRateDto {
  return {
    id: rate.id,
    materialId: rate.materialId,
    material: rate.material,
    pricePerGram: decimalToApi(rate.pricePerGram, 4),
    currency: rate.currency,
    source: rate.source,
    recordedAt: rate.recordedAt,
    isManual: rate.isManual,
    createdAt: rate.createdAt,
  }
}
