import { env } from '../../config/env.ts'
import { NotFoundError } from '../../shared/errors/app-error.ts'
import type { MaterialRepository } from '../materials/material.repository.ts'
import { toMetalRateDto } from './rate.mapper.ts'
import type { MetalRateRepository } from './rate.repository.ts'
import type { CreateMetalRateBody, ListMetalRatesQuery } from './rate.schemas.ts'
import type { MetalRateDto, MetalRateListDto } from './rate.types.ts'

export interface MetalRateService {
  create(input: CreateMetalRateBody): Promise<MetalRateDto>
  list(query: ListMetalRatesQuery): Promise<MetalRateListDto>
}

export interface MetalRateServiceDeps {
  rates: MetalRateRepository
  materials: MaterialRepository
}

export function createMetalRateService({ rates, materials }: MetalRateServiceDeps): MetalRateService {
  return {
    async create(input) {
      const material = await materials.findById(input.materialId, true)

      if (!material) {
        throw new NotFoundError('Material not found')
      }

      const rate = await rates.create({
        materialId: input.materialId,
        pricePerGram: input.pricePerGram,
        currency: input.currency ?? env.DEFAULT_CURRENCY,
        source: input.source,
        recordedAt: input.recordedAt ?? new Date(),
      })

      return toMetalRateDto(rate)
    },

    async list(query) {
      const skip = (query.page - 1) * query.pageSize
      const { items, total } = await rates.findMany({
        skip,
        take: query.pageSize,
        materialId: query.materialId,
        currency: query.currency,
        from: query.from,
        to: query.to,
      })

      return {
        items: items.map(toMetalRateDto),
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
        },
      }
    },
  }
}
