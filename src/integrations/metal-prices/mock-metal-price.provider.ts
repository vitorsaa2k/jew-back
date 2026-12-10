import type {
  FetchMetalPricesInput,
  MetalPriceProvider,
  MetalPriceQuote,
} from './metal-price-provider.ts'

const MOCK_PRICES_PER_GRAM: Record<string, string> = {
  XAU: '500.0000',
  GOLD: '500.0000',
  XAG: '7.0000',
  SILVER: '7.0000',
}

export function createMockMetalPriceProvider({
  now = () => new Date(),
}: {
  now?: () => Date
} = {}): MetalPriceProvider {
  return {
    name: 'mock',
    isConfigured: true,

    async fetchRates(input: FetchMetalPricesInput): Promise<MetalPriceQuote[]> {
      const recordedAt = now()
      const day = recordedAt.toISOString().slice(0, 10)

      return input.materialCodes.flatMap((materialCode) => {
        const pricePerGram = MOCK_PRICES_PER_GRAM[materialCode.toUpperCase()]

        if (!pricePerGram) {
          return []
        }

        return [
          {
            materialCode,
            pricePerGram,
            currency: input.currency,
            sourceRef: `mock:${input.currency}:${materialCode}:${day}`,
            recordedAt: recordedAt.toISOString(),
          },
        ]
      })
    },
  }
}
