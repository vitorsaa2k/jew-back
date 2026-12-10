import type { PrismaClient } from '../../generated/prisma/client.ts'
import type { MetalRateRepository } from './rate.repository.ts'
import type {
  CreateMetalRateInput,
  ListMetalRatesParams,
  ListMetalRatesResult,
  MetalRateRecord,
} from './rate.types.ts'

const materialSelect = {
  select: { id: true, code: true, name: true },
} as const

export function createMetalRateRepository(db: PrismaClient): MetalRateRepository {
  return {
    create(data: CreateMetalRateInput): Promise<MetalRateRecord> {
      return db.metalRate.create({
        data: {
          materialId: data.materialId,
          pricePerGram: data.pricePerGram,
          currency: data.currency,
          source: data.source,
          sourceRef: data.sourceRef ?? null,
          recordedAt: data.recordedAt,
          isManual: data.isManual ?? true,
        },
        include: { material: materialSelect },
      })
    },

    findLatest(materialId, currency, asOf = new Date()) {
      return db.metalRate.findFirst({
        where: {
          materialId,
          currency,
          recordedAt: { lte: asOf },
        },
        include: { material: materialSelect },
        orderBy: [{ recordedAt: 'desc' }, { createdAt: 'desc' }],
      })
    },

    findLatestForMaterials(materialIds, currency, asOf = new Date()) {
      if (materialIds.length === 0) {
        return Promise.resolve([])
      }

      return db.metalRate.findMany({
        where: {
          materialId: { in: materialIds },
          currency,
          recordedAt: { lte: asOf },
        },
        include: { material: materialSelect },
        orderBy: [{ materialId: 'asc' }, { recordedAt: 'desc' }, { createdAt: 'desc' }],
        distinct: ['materialId'],
      })
    },

    async findMany({
      skip,
      take,
      materialId,
      currency,
      from,
      to,
    }: ListMetalRatesParams): Promise<ListMetalRatesResult> {
      const where = {
        ...(materialId ? { materialId } : {}),
        ...(currency ? { currency } : {}),
        ...(from || to
          ? {
              recordedAt: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      }

      const [items, total] = await db.$transaction([
        db.metalRate.findMany({
          where,
          include: { material: materialSelect },
          orderBy: [{ recordedAt: 'desc' }, { createdAt: 'desc' }],
          skip,
          take,
        }),
        db.metalRate.count({ where }),
      ])

      return { items, total }
    },
  }
}
