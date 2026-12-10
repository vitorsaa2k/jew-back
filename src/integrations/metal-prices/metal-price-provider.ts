export interface FetchMetalPricesInput {
  materialCodes: string[]
  currency: string
}

export interface MetalPriceQuote {
  materialCode: string
  pricePerGram: string
  currency: string
  sourceRef: string
  recordedAt: string
}

export interface MetalPriceProvider {
  readonly name: string
  readonly isConfigured: boolean
  fetchRates(input: FetchMetalPricesInput): Promise<MetalPriceQuote[]>
}
