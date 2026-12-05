import type { Prisma, PrismaClient } from '../../generated/prisma/client.ts'
import { isUniqueConstraintError } from '../../shared/database/prisma-errors.ts'
import type { PaymentRepository } from './payment.repository.ts'
import type {
  ApplyPaymentEventData,
  ApplyPaymentEventResult,
  SetProviderDetailsData,
} from './payment.types.ts'

const paymentInclude = {
  events: { orderBy: { createdAt: 'asc' as const } },
} as const

export function createPaymentRepository(db: PrismaClient): PaymentRepository {
  function findById(id: string) {
    return db.payment.findUnique({
      where: { id },
      include: paymentInclude,
    })
  }

  return {
    findById,

    findByProviderPaymentId(provider, providerPaymentId) {
      return db.payment.findFirst({
        where: { provider, providerPaymentId },
        include: paymentInclude,
      })
    },

    async hasProcessedEvent(providerEventId) {
      const event = await db.paymentEvent.findUnique({
        where: { providerEventId },
        select: { id: true },
      })

      return event !== null
    },

    async setProviderDetails(id: string, data: SetProviderDetailsData) {
      return db.$transaction(async (tx) => {
        await tx.payment.update({
          where: { id },
          data: {
            providerPaymentId: data.providerPaymentId,
            instructions: data.instructions as Prisma.InputJsonValue,
            metadata:
              data.metadata === undefined
                ? undefined
                : (data.metadata as Prisma.InputJsonValue),
          },
        })

        const existing = await tx.paymentEvent.findUnique({
          where: { providerEventId: data.eventId },
        })

        if (!existing) {
          await tx.paymentEvent.create({
            data: {
              paymentId: id,
              providerEventId: data.eventId,
              type: 'PAYMENT_CREATED',
              payload: {
                providerPaymentId: data.providerPaymentId,
                createdAt: data.occurredAt.toISOString(),
              },
            },
          })
        }

        const payment = await tx.payment.findUnique({
          where: { id },
          include: paymentInclude,
        })

        if (!payment) {
          throw new Error(`Payment ${id} not found after provider update`)
        }

        return payment
      })
    },

    async applyEvent(data: ApplyPaymentEventData): Promise<ApplyPaymentEventResult> {
      try {
        return await db.$transaction(async (tx) => {
          const existing = await tx.paymentEvent.findUnique({
            where: { providerEventId: data.providerEventId },
          })

          if (existing) {
            return { duplicate: true }
          }

          const currentOrder = await tx.order.findUnique({
            where: { id: data.orderId },
            select: { status: true, paymentStatus: true },
          })

          if (!currentOrder) {
            throw new Error(`Order ${data.orderId} not found`)
          }

          await tx.paymentEvent.create({
            data: {
              paymentId: data.paymentId,
              providerEventId: data.providerEventId,
              type: data.type,
              ...(data.payload === undefined
                ? {}
                : { payload: data.payload as Prisma.InputJsonValue }),
            },
          })

          await tx.payment.update({
            where: { id: data.paymentId },
            data: {
              status: data.paymentStatus,
              ...(data.paymentStatus === 'PAID' ? { paidAt: data.occurredAt } : {}),
              ...(data.paymentStatus === 'FAILED' ? { failedAt: data.occurredAt } : {}),
              ...(data.paymentStatus === 'REFUNDED' ||
              data.paymentStatus === 'PARTIALLY_REFUNDED'
                ? { refundedAt: data.occurredAt }
                : {}),
            },
          })

          const nextOrderStatus = data.orderStatus ?? currentOrder.status

          await tx.order.update({
            where: { id: data.orderId },
            data: {
              paymentStatus: data.orderPaymentStatus,
              ...(data.orderStatus ? { status: data.orderStatus } : {}),
            },
          })

          if (
            currentOrder.status !== nextOrderStatus ||
            currentOrder.paymentStatus !== data.orderPaymentStatus
          ) {
            await tx.orderStatusHistory.create({
              data: {
                orderId: data.orderId,
                fromStatus: currentOrder.status,
                toStatus: nextOrderStatus,
                fromPaymentStatus: currentOrder.paymentStatus,
                toPaymentStatus: data.orderPaymentStatus,
                source: data.source,
                actorUserId: data.actorUserId ?? null,
                reason: data.reason ?? null,
              },
            })
          }

          return { duplicate: false }
        })
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          return { duplicate: true }
        }

        throw error
      }
    },
  }
}
