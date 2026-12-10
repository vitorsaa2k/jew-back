import { describe, expect, it } from 'vitest'
import { createMetalRateSyncService } from './metal-rate-sync.service.ts'
import type { MetalPriceProvider } from '../../integrations/metal-prices/metal-price-provider.ts'
import { ServiceUnavailableError } from '../../shared/errors/app-error.ts'
import { createTestContext } from '../../test-utils/test-app.ts'

function provider(
  fetchRates: MetalPriceProvider['fetchRates'],
  configured = true,
): MetalPriceProvider {
  return {
    name: 'test-provider',
    isConfigured: configured,
    fetchRates,
  }
}

describe('MetalRateSyncService', () => {
  it('saves valid quotes and reports duplicates, unmatched and invalid quotes', async () => {
    const context = createTestContext()
    const requests: { materialCodes: string[]; currency: string }[] = []
    const service = createMetalRateSyncService({
      materials: context.materials,
      rates: context.rates,
      provider: provider(async (input) => {
        requests.push(input)
        return [
          {
            materialCode: 'GOLD',
            pricePerGram: '512.3456',
            currency: 'BRL',
            sourceRef: 'quote-1',
            recordedAt: '2026-12-06T10:00:00.000Z',
          },
          {
            materialCode: 'GOLD',
            pricePerGram: '513.0000',
            currency: 'BRL',
            sourceRef: 'quote-1',
            recordedAt: '2026-12-06T10:00:00.000Z',
          },
          {
            materialCode: 'SILVER',
            pricePerGram: '0',
            currency: 'BRL',
            sourceRef: 'quote-2',
            recordedAt: '2026-12-06T10:00:00.000Z',
          },
          {
            materialCode: 'PLATINUM',
            pricePerGram: '100',
            currency: 'BRL',
            sourceRef: 'quote-3',
            recordedAt: '2026-12-06T10:00:00.000Z',
          },
        ]
      }),
      logger: { error() {} },
    })

    const result = await service.sync()

    expect(requests).toHaveLength(1)
    expect(requests[0]?.materialCodes).toEqual(['GOLD', 'SILVER'])
    expect(result).toMatchObject({
      provider: 'test-provider',
      configured: true,
      currency: 'BRL',
      requestedMaterials: 2,
      quotesReceived: 4,
      saved: 1,
      skippedDuplicates: 1,
      unmatchedQuotes: 1,
      invalidQuotes: 1,
    })
    expect(context.rates.records).toHaveLength(1)
    expect(context.rates.records[0]).toMatchObject({
      material: { code: 'GOLD' },
      source: 'test-provider',
      sourceRef: 'quote-1',
      isManual: false,
    })
    expect(context.rates.records[0]?.pricePerGram.toString()).toBe('512.3456')
  })

  it('does not save the same provider quote twice', async () => {
    const context = createTestContext()
    const service = createMetalRateSyncService({
      materials: context.materials,
      rates: context.rates,
      provider: provider(async () => [
        {
          materialCode: 'GOLD',
          pricePerGram: '500.0000',
          currency: 'BRL',
          sourceRef: 'daily-2026-12-06',
          recordedAt: '2026-12-06T10:00:00.000Z',
        },
      ]),
      logger: { error() {} },
    })

    const first = await service.sync()
    const second = await service.sync()

    expect(first.saved).toBe(1)
    expect(second.saved).toBe(0)
    expect(second.skippedDuplicates).toBe(1)
    expect(context.rates.records).toHaveLength(1)
  })

  it('does nothing when the provider is not configured', async () => {
    const context = createTestContext()
    let calls = 0
    const service = createMetalRateSyncService({
      materials: context.materials,
      rates: context.rates,
      provider: provider(async () => {
        calls += 1
        return []
      }, false),
      logger: { error() {} },
    })

    const result = await service.sync()

    expect(calls).toBe(0)
    expect(result.configured).toBe(false)
    expect(result.saved).toBe(0)
    expect(result.requestedMaterials).toBe(0)
  })

  it('converts provider failures into service unavailable errors', async () => {
    const context = createTestContext()
    const service = createMetalRateSyncService({
      materials: context.materials,
      rates: context.rates,
      provider: provider(async () => {
        throw new Error('upstream timeout')
      }),
      logger: { error() {} },
    })

    await expect(service.sync()).rejects.toBeInstanceOf(ServiceUnavailableError)
    expect(context.rates.records).toHaveLength(0)
  })
})
