import type { PrismaClient } from '../../generated/prisma/client.ts'
import type { CustomRequestRepository } from './custom-request.repository.ts'
import type {
  AddAttachmentData,
  CreateCustomRequestData,
  CustomRequestListParams,
  CustomRequestListResult,
} from './custom-request.types.ts'

const customRequestInclude = {
  customer: {
    select: { id: true, name: true, email: true, phone: true },
  },
  material: {
    select: { id: true, code: true, name: true },
  },
  purity: {
    select: { id: true, materialId: true, code: true, name: true },
  },
  attachments: {
    orderBy: { createdAt: 'asc' as const },
  },
} as const

export function createCustomRequestRepository(db: PrismaClient): CustomRequestRepository {
  return {
    findById(id) {
      return db.customOrderRequest.findUnique({
        where: { id },
        include: customRequestInclude,
      })
    },

    async findMany({
      skip,
      take,
      customerId,
      status,
    }: CustomRequestListParams): Promise<CustomRequestListResult> {
      const where = {
        ...(customerId ? { customerId } : {}),
        ...(status ? { status } : {}),
      }

      const [items, total] = await db.$transaction([
        db.customOrderRequest.findMany({
          where,
          include: customRequestInclude,
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        db.customOrderRequest.count({ where }),
      ])

      return { items, total }
    },

    create(data: CreateCustomRequestData) {
      return db.customOrderRequest.create({
        data: {
          customerId: data.customerId,
          jewelryType: data.jewelryType,
          materialId: data.materialId ?? null,
          purityId: data.purityId ?? null,
          approximateWeightGrams: data.approximateWeightGrams ?? null,
          size: data.size ?? null,
          description: data.description,
          customizationRequirements: data.customizationRequirements ?? null,
        },
        include: customRequestInclude,
      })
    },

    updateStatus(id, status) {
      return db.customOrderRequest.update({
        where: { id },
        data: { status },
        include: customRequestInclude,
      })
    },

    addAttachment(data: AddAttachmentData) {
      return db.customRequestAttachment.create({ data })
    },

    findAttachment(customRequestId, attachmentId) {
      return db.customRequestAttachment.findFirst({
        where: { id: attachmentId, customRequestId },
      })
    },

    countAttachments(customRequestId) {
      return db.customRequestAttachment.count({ where: { customRequestId } })
    },
  }
}
