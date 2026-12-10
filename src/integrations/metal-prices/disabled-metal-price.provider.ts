import type { MetalPriceProvider } from './metal-price-provider.ts'

export function createDisabledMetalPriceProvider(): MetalPriceProvider {
  return {
    name: 'disabled',
    isConfigured: false,

    async fetchRates(): Promise<never> {
      throw new Error('Metal price provider is not configured')
    },
  }
}
