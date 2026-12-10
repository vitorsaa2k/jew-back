import { env } from '../../config/env.ts'
import { isUniqueConstraintError } from '../../shared/database/prisma-errors.ts'
import { ServiceUnavailableError } from '../../shared/errors/app-error.ts'
import { Decimal, positiveDecimalStringSchema } from '../../shared/money/money.ts'
import type { MetalPriceProvider } from '../../integrations/metal-prices/metal-price-provider.ts'
import type { MaterialRepository } from '../materials/material.repository.ts'
import type { MetalRateRepository } from './rate.repository.ts'

export interface MetalRateSyncResult {
  provider: string
  configured: boolean
  currency: string
  requestedMaterials: number
  quotesReceived: number
  saved: number
  skippedDuplicates: number
  unmatchedQuotes: number
  invalidQuotes: number
}

export interface MetalRateSyncService {
  sync(): Promise<MetalRateSyncResult>
}

export interface MetalRateSyncServiceDeps {
  materials: MaterialRepository
  rates: MetalRateRepository
  provider: MetalPriceProvider
  currency?: string
  logger?: Pick<Console, 'error'>
}

export function createMetalRateSyncService({
  materials,
  rates,
  provider,
  currency = env.DEFAULT_CURRENCY,
  logger = console,
}: MetalRateSyncServiceDeps): MetalRateSyncService {
  return {
    async sync() {
      const result: MetalRateSyncResult = {
        provider: provider.name,
        configured: provider.isConfigured,
        currency,
        requestedMaterials: 0,
        quotesReceived: 0,
        saved: 0,
        skippedDuplicates: 0,
        unmatchedQuotes: 0,
        invalidQuotes: 0,
      }

      if (!provider.isConfigured) {
        return result
      }

      const activeMaterials = await materials.findMany(false)
      const byCode = new Map(
        activeMaterials.map((material) => [material.code.toUpperCase(), material]),
      )
      result.requestedMaterials = activeMaterials.length

      if (activeMaterials.length === 0) {
        return result
      }

      let quotes

      try {
        quotes = await provider.fetchRates({
          materialCodes: activeMaterials.map((material) => material.code),
          currency,
        })
      } catch (error) {
        logger.error('Metal price provider request failed', error)
        throw new ServiceUnavailableError('Metal price provider request failed')
      }

      result.quotesReceived = quotes.length

      for (const quote of quotes) {
        const material = byCode.get(quote.materialCode.toUpperCase())

        if (!material) {
          result.unmatchedQuotes += 1
          continue
        }

        const price = positiveDecimalStringSchema.safeParse(quote.pricePerGram)

        if (
          !price.success ||
          !new Decimal(price.data).gt(0) ||
          quote.currency !== currency ||
          quote.sourceRef.trim().length === 0 ||
          quote.sourceRef.length > 200 ||
          Number.isNaN(new Date(quote.recordedAt).getTime())
        ) {
          result.invalidQuotes += 1
          continue
        }

        try {
          await rates.create({
            materialId: material.id,
            pricePerGram: price.data,
            currency,
            source: provider.name,
            sourceRef: quote.sourceRef,
            recordedAt: new Date(quote.recordedAt),
            isManual: false,
          })
          result.saved += 1
        } catch (error) {
          if (!isUniqueConstraintError(error)) {
            throw error
          }

          result.skippedDuplicates += 1
        }
      }

      return result
    },
  }
}
