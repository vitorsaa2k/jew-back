import type { PrismaClient } from '../../generated/prisma/client.ts'
import type { QuotationRepository } from './quotation.repository.ts'
import type {
  CreateQuotationData,
  ExpireOverdueResult,
  QuotationListParams,
  QuotationListResult,
  UpdateQuotationData,
  UpdateQuotationStatusData,
} from './quotation.types.ts'

const quotationInclude = {
  customer: {
    select: { id: true, name: true, email: true, phone: true },
  },
  customRequest: {
    select: { id: true, jewelryType: true, status: true },
  },
  material: {
    select: { id: true, code: true, name: true },
  },
  purity: {
    select: { id: true, materialId: true, code: true, name: true },
  },
} as const

export function createQuotationRepository(db: PrismaClient): QuotationRepository {
  return {
    findById(id) {
      return db.quotation.findUnique({
        where: { id },
        include: quotationInclude,
      })
    },

    async findMany({
      skip,
      take,
      customerId,
      customRequestId,
      status,
    }: QuotationListParams): Promise<QuotationListResult> {
      const where = {
        ...(customerId ? { customerId } : {}),
        ...(customRequestId ? { customRequestId } : {}),
        ...(status ? { status } : {}),
      }

      const [items, total] = await db.$transaction([
        db.quotation.findMany({
          where,
          include: quotationInclude,
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        db.quotation.count({ where }),
      ])

      return { items, total }
    },

    create(data: CreateQuotationData) {
      return db.quotation.create({
        data: {
          customerId: data.customerId,
          customRequestId: data.customRequestId ?? null,
          jewelryType: data.jewelryType ?? null,
          description: data.description ?? null,
          customizationRequirements: data.customizationRequirements ?? null,
          materialId: data.materialId ?? null,
          purityId: data.purityId ?? null,
          weightGrams: data.weightGrams ?? null,
          currency: data.currency,
          materialCost: data.materialCost,
          laborCost: data.laborCost,
          additionalCosts: data.additionalCosts,
          discount: data.discount,
          manualAdjustment: data.manualAdjustment,
          finalPrice: data.finalPrice,
          estimatedDeliveryDays: data.estimatedDeliveryDays ?? null,
          expiresAt: data.expiresAt,
          notes: data.notes ?? null,
        },
        include: quotationInclude,
      })
    },

    update(id, data: UpdateQuotationData) {
      return db.quotation.update({
        where: { id },
        data,
        include: quotationInclude,
      })
    },

    updateStatus(id, data: UpdateQuotationStatusData) {
      return db.quotation.update({
        where: { id },
        data,
        include: quotationInclude,
      })
    },

    countActiveByCustomRequest(customRequestId, excludeId) {
      return db.quotation.count({
        where: {
          customRequestId,
          status: { in: ['DRAFT', 'SENT'] },
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
      })
    },

    async expireOverdue(now): Promise<ExpireOverdueResult> {
      const overdue = await db.quotation.findMany({
        where: { status: 'SENT', expiresAt: { lte: now } },
        select: { id: true, customRequestId: true },
      })

      if (overdue.length === 0) {
        return { count: 0, customRequestIds: [] }
      }

      await db.quotation.updateMany({
        where: { id: { in: overdue.map((quotation) => quotation.id) } },
        data: { status: 'EXPIRED' },
      })

      const customRequestIds = [
        ...new Set(
          overdue
            .map((quotation) => quotation.customRequestId)
            .filter((id): id is string => id !== null),
        ),
      ]

      return { count: overdue.length, customRequestIds }
    },
  }
}
