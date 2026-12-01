import type {
  CreateMetalRateInput,
  ListMetalRatesParams,
  ListMetalRatesResult,
  MetalRateRecord,
} from './rate.types.ts'

export interface MetalRateRepository {
  create(data: CreateMetalRateInput): Promise<MetalRateRecord>
  findLatest(materialId: string, currency: string, asOf?: Date): Promise<MetalRateRecord | null>
  findLatestForMaterials(
    materialIds: string[],
    currency: string,
    asOf?: Date,
  ): Promise<MetalRateRecord[]>
  findMany(params: ListMetalRatesParams): Promise<ListMetalRatesResult>
}
