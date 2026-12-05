import type { Prisma, PrismaClient } from '../../generated/prisma/client.ts'
import type { OrderRepository } from './order.repository.ts'
import type {
  CreateOrderData,
  OrderListParams,
  OrderListResult,
  UpdateOrderStatusData,
} from './order.types.ts'

const orderInclude = {
  customer: {
    select: { id: true, name: true, email: true, phone: true },
  },
  quotation: {
    select: { id: true, status: true },
  },
  items: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      customization: true,
      snapshot: true,
    },
  },
  payments: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      events: { orderBy: { createdAt: 'asc' as const } },
    },
  },
  statusHistory: {
    orderBy: { createdAt: 'asc' as const },
  },
} as const

export function createOrderRepository(db: PrismaClient): OrderRepository {
  async function findById(id: string) {
    return db.order.findUnique({
      where: { id },
      include: orderInclude,
    })
  }

  return {
    async create(data: CreateOrderData) {
      return db.$transaction(async (tx) => {
        const order = await tx.order.create({
          data: {
            orderNumber: data.orderNumber,
            customerId: data.customerId,
            quotationId: data.quotationId ?? null,
            status: data.status,
            paymentStatus: data.paymentStatus,
            currency: data.currency,
            subtotal: data.subtotal,
            total: data.total,
            deliveryMethod: data.deliveryMethod,
            deliveryRecipient: data.deliveryRecipient ?? null,
            deliveryPhone: data.deliveryPhone ?? null,
            deliveryStreet: data.deliveryStreet ?? null,
            deliveryNumber: data.deliveryNumber ?? null,
            deliveryComplement: data.deliveryComplement ?? null,
            deliveryNeighborhood: data.deliveryNeighborhood ?? null,
            deliveryCity: data.deliveryCity ?? null,
            deliveryState: data.deliveryState ?? null,
            deliveryPostalCode: data.deliveryPostalCode ?? null,
            deliveryCountry: data.deliveryCountry ?? null,
            notes: data.notes ?? null,
            items: {
              create: data.items.map((item) => ({
                productId: item.productId ?? null,
                variantId: item.variantId ?? null,
                source: item.source,
                productName: item.productName,
                variantName: item.variantName ?? null,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                totalPrice: item.totalPrice,
                currency: item.currency,
                customization: item.customization
                  ? { create: item.customization }
                  : undefined,
                snapshot: { create: item.snapshot },
              })),
            },
            payments: {
              create: {
                method: data.payment.method,
                status: data.payment.status,
                amount: data.payment.amount,
                currency: data.payment.currency,
                provider: data.payment.provider,
              },
            },
            statusHistory: {
              create: {
                fromStatus: data.history.fromStatus ?? null,
                toStatus: data.history.toStatus,
                fromPaymentStatus: data.history.fromPaymentStatus ?? null,
                toPaymentStatus: data.history.toPaymentStatus,
                source: data.history.source,
                actorUserId: data.history.actorUserId ?? null,
                reason: data.history.reason ?? null,
              },
            },
          },
        })

        const created = await tx.order.findUnique({
          where: { id: order.id },
          include: orderInclude,
        })

        if (!created) {
          throw new Error(`Order ${order.id} not found after create`)
        }

        return created
      })
    },

    findById,

    findByQuotationId(quotationId) {
      return db.order.findUnique({
        where: { quotationId },
        include: orderInclude,
      })
    },

    async findMany({
      skip,
      take,
      customerId,
      status,
      paymentStatus,
      search,
      from,
      to,
    }: OrderListParams): Promise<OrderListResult> {
      const where: Prisma.OrderWhereInput = {
        ...(customerId ? { customerId } : {}),
        ...(status ? { status } : {}),
        ...(paymentStatus ? { paymentStatus } : {}),
        ...(search
          ? {
              OR: [
                { orderNumber: { contains: search, mode: 'insensitive' } },
                { customer: { name: { contains: search, mode: 'insensitive' } } },
                { customer: { email: { contains: search, mode: 'insensitive' } } },
              ],
            }
          : {}),
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      }

      const [items, total] = await db.$transaction([
        db.order.findMany({
          where,
          include: orderInclude,
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        db.order.count({ where }),
      ])

      return { items, total }
    },

    async updateStatus(id: string, data: UpdateOrderStatusData) {
      return db.$transaction(async (tx) => {
        const current = await tx.order.findUnique({
          where: { id },
          select: { status: true, paymentStatus: true },
        })

        if (!current) {
          throw new Error(`Order ${id} not found`)
        }

        await tx.order.update({
          where: { id },
          data: { status: data.status },
        })

        await tx.orderStatusHistory.create({
          data: {
            orderId: id,
            fromStatus: current.status,
            toStatus: data.status,
            fromPaymentStatus: current.paymentStatus,
            toPaymentStatus: current.paymentStatus,
            source: data.source,
            actorUserId: data.actorUserId,
            reason: data.reason ?? null,
          },
        })

        const updated = await tx.order.findUnique({
          where: { id },
          include: orderInclude,
        })

        if (!updated) {
          throw new Error(`Order ${id} not found after status update`)
        }

        return updated
      })
    },
  }
}
