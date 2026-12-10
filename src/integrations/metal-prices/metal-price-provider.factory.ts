import type { Env } from '../../config/env.ts'
import { createDisabledMetalPriceProvider } from './disabled-metal-price.provider.ts'
import type { MetalPriceProvider } from './metal-price-provider.ts'
import { createMockMetalPriceProvider } from './mock-metal-price.provider.ts'

export function createMetalPriceProvider(env: Env): MetalPriceProvider {
  switch (env.METAL_PRICE_PROVIDER) {
    case 'mock':
      return createMockMetalPriceProvider()
    case 'disabled':
      return createDisabledMetalPriceProvider()
  }
}
