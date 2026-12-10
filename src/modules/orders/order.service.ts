import { randomBytes } from 'node:crypto'
import { env } from '../../config/env.ts'
import { Decimal, roundCurrency } from '../../shared/money/money.ts'
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error.ts'
import { hasPermission, PERMISSIONS } from '../../shared/auth/permissions.ts'
import { isUniqueConstraintError } from '../../shared/database/prisma-errors.ts'
import type { AuthenticatedUser } from '../../shared/types/hono.ts'
import type { DeliveryMethod, OrderStatus, PaymentMethod } from '../../generated/prisma/enums.ts'
import type { CustomerService } from '../customers/customer.service.ts'
import type { ProductRepository } from '../catalog/product.repository.ts'
import type { QuotationRepository } from '../quotations/quotation.repository.ts'
import type { PaymentService } from '../payments/payment.service.ts'
import type { PricingService } from '../pricing/pricing.service.ts'
import type { ProductionTaskGenerator } from '../production/production-task.types.ts'
import {
  noopNotificationPublisher,
  type NotificationPublisher,
} from '../notifications/notification.types.ts'
import { assertOrderTransition } from './order-transitions.ts'
import { toAdminOrderDto, toOrderDto } from './order.mapper.ts'
import type { OrderRepository } from './order.repository.ts'
import type {
  CreateOrderBody,
  OrderFromQuotationBody,
  OrderListQuery,
  UpdateOrderStatusBody,
} from './order.schemas.ts'
import type {
  AdminOrderDto,
  AdminOrderListDto,
  CreateOrderData,
  CreatePricingSnapshotData,
  OrderDto,
  OrderListDto,
  OrderRecord,
} from './order.types.ts'

export interface OrderService {
  create(actor: AuthenticatedUser, input: CreateOrderBody): Promise<OrderDto>
  createFromQuotation(
    actor: AuthenticatedUser,
    input: OrderFromQuotationBody,
  ): Promise<OrderDto>
  list(actor: AuthenticatedUser, query: OrderListQuery): Promise<OrderListDto | AdminOrderListDto>
  listDashboard(query: OrderListQuery): Promise<AdminOrderListDto>
  getById(actor: AuthenticatedUser, id: string): Promise<OrderDto | AdminOrderDto>
  getDashboardById(id: string): Promise<AdminOrderDto>
  getAdminById(id: string): Promise<AdminOrderDto>
  updateStatus(
    actor: AuthenticatedUser,
    id: string,
    input: UpdateOrderStatusBody,
  ): Promise<AdminOrderDto>
}

export interface OrderServiceDeps {
  orders: OrderRepository
  customerService: CustomerService
  products: ProductRepository
  quotations: QuotationRepository
  pricing: PricingService
  paymentService: PaymentService
  production: ProductionTaskGenerator
  notificationPublisher?: NotificationPublisher
  now?: () => Date
}

interface DeliveryColumns {
  deliveryMethod: DeliveryMethod
  deliveryRecipient: string | null
  deliveryPhone: string | null
  deliveryStreet: string | null
  deliveryNumber: string | null
  deliveryComplement: string | null
  deliveryNeighborhood: string | null
  deliveryCity: string | null
  deliveryState: string | null
  deliveryPostalCode: string | null
  deliveryCountry: string | null
}

function isManager(actor: AuthenticatedUser): boolean {
  return hasPermission(actor.role, PERMISSIONS.ORDERS_MANAGE)
}

function assertManager(actor: AuthenticatedUser): void {
  if (!isManager(actor)) {
    throw new ForbiddenError('You do not have permission to manage orders')
  }
}

function generateOrderNumber(now: Date): string {
  const date = now.toISOString().slice(0, 10).replaceAll('-', '')
  const suffix = randomBytes(4).toString('hex').toUpperCase()

  return `ORD-${date}-${suffix}`
}

function toDeliveryColumns(delivery: CreateOrderBody['delivery']): DeliveryColumns {
  if (delivery.method === 'PICKUP') {
    return {
      deliveryMethod: 'PICKUP',
      deliveryRecipient: null,
      deliveryPhone: null,
      deliveryStreet: null,
      deliveryNumber: null,
      deliveryComplement: null,
      deliveryNeighborhood: null,
      deliveryCity: null,
      deliveryState: null,
      deliveryPostalCode: null,
      deliveryCountry: null,
    }
  }

  const address = delivery.address

  return {
    deliveryMethod: 'DELIVERY',
    deliveryRecipient: address.recipientName,
    deliveryPhone: address.phone,
    deliveryStreet: address.street,
    deliveryNumber: address.number,
    deliveryComplement: address.complement ?? null,
    deliveryNeighborhood: address.neighborhood,
    deliveryCity: address.city,
    deliveryState: address.state,
    deliveryPostalCode: address.postalCode,
    deliveryCountry: address.country ?? null,
  }
}

function pagination(page: number, pageSize: number, total: number) {
  return {
    page,
    pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
  }
}

export function createOrderService({
  orders,
  customerService,
  products,
  quotations,
  pricing,
  paymentService,
  production,
  notificationPublisher = noopNotificationPublisher,
  now = () => new Date(),
}: OrderServiceDeps): OrderService {
  async function persistWithOrderNumber(
    build: (orderNumber: string) => CreateOrderData,
  ): Promise<OrderRecord> {
    let lastError: unknown

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await orders.create(build(generateOrderNumber(now())))
      } catch (error) {
        if (!isUniqueConstraintError(error)) {
          throw error
        }

        lastError = error
      }
    }

    throw lastError
  }

  async function initializePayment(order: OrderRecord): Promise<OrderRecord> {
    await paymentService.initializeForOrder(order)

    return (await orders.findById(order.id)) ?? order
  }

  async function publishStatusChange(order: OrderRecord): Promise<void> {
    if (order.status === 'READY') {
      await notificationPublisher.publish({
        type: 'ORDER_READY',
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerId: order.customerId,
      })
      return
    }

    if (order.status === 'DELIVERED' || order.status === 'CANCELLED') {
      await notificationPublisher.publish({
        type: 'ORDER_STATUS_CHANGED',
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerId: order.customerId,
        status: order.status,
      })
    }
  }

  async function listOrders(
    manager: boolean,
    actor: AuthenticatedUser | null,
    query: OrderListQuery,
  ): Promise<OrderListDto | AdminOrderListDto> {
    let customerId = query.customerId

    if (!manager) {
      if (!actor) {
        throw new ForbiddenError('You do not have permission to read orders')
      }

      const customer = await customerService.ensureForUser(actor)

      if (customerId && customerId !== customer.id) {
        throw new ForbiddenError('You do not have access to this customer')
      }

      customerId = customer.id
    }

    const { items, total } = await orders.findMany({
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      customerId,
      status: query.status,
      paymentStatus: query.paymentStatus,
      search: query.search,
      from: query.from,
      to: query.to,
    })

    const page = pagination(query.page, query.pageSize, total)

    return manager
      ? { items: items.map(toAdminOrderDto), pagination: page }
      : { items: items.map(toOrderDto), pagination: page }
  }

  return {
    async create(actor, input) {
      const customer = await customerService.ensureForUser(actor)
      const timestamp = now()
      const items: CreateOrderData['items'] = []
      let subtotal = new Decimal(0)
      let currency = env.DEFAULT_CURRENCY

      for (const line of input.items) {
        const product = await products.findByVariantId(line.variantId)

        if (
          !product ||
          !product.isPublished ||
          product.isArchived ||
          product.variants.find((variant) => variant.id === line.variantId)?.isActive !== true
        ) {
          throw new NotFoundError('Product variant not found')
        }

        const variant = product.variants.find((item) => item.id === line.variantId)

        if (!variant) {
          throw new NotFoundError('Product variant not found')
        }

        if (line.size && !variant.availableSizes.includes(line.size)) {
          throw new ValidationError('Selected size is not available for this variant')
        }

        const result = await pricing.calculateVariant({
          variant,
          product,
          quantity: line.quantity,
          asOf: timestamp,
          includeInternal: true,
          currency,
        })

        if (!result.price || !result.breakdown) {
          throw new ValidationError('This product variant cannot be ordered online')
        }

        currency = result.price.currency
        subtotal = subtotal.plus(result.price.totalPrice)

        const snapshot: CreatePricingSnapshotData =
          result.breakdown.priceSource === 'FIXED_PRICE'
            ? {
                source: 'FIXED_PRICE',
                quantity: line.quantity,
                currency: result.price.currency,
                materialCost: '0',
                laborCost: '0',
                additionalCosts: '0',
                discount: '0',
                manualAdjustment: '0',
                unroundedUnitPrice: result.breakdown.unroundedUnitPrice,
                unitPrice: result.breakdown.unitPrice,
                totalPrice: result.breakdown.totalPrice,
                finalPrice: result.breakdown.totalPrice,
              }
            : {
                source: 'MATERIAL_BASED',
                quantity: line.quantity,
                currency: result.price.currency,
                materialId: variant.materialId,
                materialCode: variant.material?.code ?? null,
                materialName: variant.material?.name ?? null,
                purityId: variant.purityId,
                purityCode: variant.purity?.code ?? null,
                purityName: variant.purity?.name ?? null,
                purityFactor: result.breakdown.purityFactor,
                weightGrams: result.breakdown.weightGrams,
                referencePricePerGram: result.breakdown.referencePricePerGram,
                referenceRateId: result.rateId ?? null,
                referenceRateRecordedAt: result.rateRecordedAt ?? null,
                materialCost: result.breakdown.metalCost,
                laborCost: result.breakdown.laborCost,
                additionalCosts: result.breakdown.additionalCosts,
                discount: '0',
                materialLossAllowance: result.breakdown.materialLossAllowance,
                marginPercentage: result.breakdown.marginPercentage,
                manualAdjustment: result.breakdown.manualAdjustment,
                baseCost: result.breakdown.baseCost,
                unroundedUnitPrice: result.breakdown.unroundedUnitPrice,
                unitPrice: result.breakdown.unitPrice,
                totalPrice: result.breakdown.totalPrice,
                finalPrice: result.breakdown.totalPrice,
                pricingRuleId: result.pricingRuleId ?? null,
                pricingRuleName: result.pricingRuleName ?? null,
                pricingRuleVersion: result.pricingRuleVersion ?? null,
              }

        items.push({
          productId: product.id,
          variantId: variant.id,
          source: 'CATALOG',
          productName: product.name,
          variantName: variant.name,
          quantity: line.quantity,
          unitPrice: result.price.unitPrice,
          totalPrice: result.price.totalPrice,
          currency: result.price.currency,
          customization:
            line.size || line.notes
              ? {
                  size: line.size ?? null,
                  notes: line.notes ?? null,
                }
              : null,
          snapshot,
        })
      }

      const total = roundCurrency(subtotal, currency)

      if (total.lte(0)) {
        throw new ValidationError('Order total must be greater than zero')
      }

      const delivery = toDeliveryColumns(input.delivery)
      const order = await persistWithOrderNumber((orderNumber) => ({
        orderNumber,
        customerId: customer.id,
        status: 'PENDING_PAYMENT',
        paymentStatus: 'PENDING',
        currency,
        subtotal: total.toFixed(4),
        total: total.toFixed(4),
        ...delivery,
        notes: input.notes ?? null,
        items,
        payment: {
          method: input.paymentMethod as PaymentMethod,
          status: 'PENDING',
          amount: total.toFixed(4),
          currency,
          provider: paymentService.providerName,
        },
        history: {
          fromStatus: null,
          toStatus: 'PENDING_PAYMENT',
          fromPaymentStatus: null,
          toPaymentStatus: 'PENDING',
          source: 'ORDER_CREATED',
          actorUserId: actor.id,
        },
      }))

      const refreshed = await initializePayment(order)

      await notificationPublisher.publish({
        type: 'NEW_ORDER',
        orderId: refreshed.id,
        orderNumber: refreshed.orderNumber,
        customerId: refreshed.customerId,
        total: refreshed.total.toFixed(4),
        currency: refreshed.currency,
      })

      return toOrderDto(refreshed)
    },

    async createFromQuotation(actor, input) {
      const quotation = await quotations.findById(input.quotationId)

      if (!quotation) {
        throw new NotFoundError('Quotation not found')
      }

      if (!isManager(actor)) {
        const customer = await customerService.ensureForUser(actor)

        if (quotation.customerId !== customer.id) {
          throw new NotFoundError('Quotation not found')
        }
      }

      if (quotation.status !== 'ACCEPTED') {
        throw new ConflictError('Only accepted quotations can be converted')
      }

      const timestamp = now()

      if (quotation.expiresAt <= timestamp) {
        throw new ConflictError('Quotation has expired')
      }

      if (quotation.finalPrice.lte(0)) {
        throw new ConflictError('Quotation final price must be greater than zero')
      }

      const existing = await orders.findByQuotationId(quotation.id)

      if (existing) {
        throw new ConflictError('Quotation has already been converted to an order')
      }

      const delivery = toDeliveryColumns(input.delivery)
      const total = roundCurrency(quotation.finalPrice, quotation.currency)
      const snapshot: CreatePricingSnapshotData = {
        source: 'QUOTATION',
        quantity: 1,
        currency: quotation.currency,
        materialId: quotation.materialId,
        materialCode: quotation.material?.code ?? null,
        materialName: quotation.material?.name ?? null,
        purityId: quotation.purityId,
        purityCode: quotation.purity?.code ?? null,
        purityName: quotation.purity?.name ?? null,
        weightGrams: quotation.weightGrams ? quotation.weightGrams.toFixed(4) : null,
        materialCost: quotation.materialCost.toFixed(4),
        laborCost: quotation.laborCost.toFixed(4),
        additionalCosts: quotation.additionalCosts.toFixed(4),
        discount: quotation.discount.toFixed(4),
        manualAdjustment: quotation.manualAdjustment.toFixed(4),
        unitPrice: total.toFixed(4),
        totalPrice: total.toFixed(4),
        finalPrice: total.toFixed(4),
      }

      let order: OrderRecord

      try {
        order = await persistWithOrderNumber((orderNumber) => ({
          orderNumber,
          customerId: quotation.customerId,
          quotationId: quotation.id,
          status: 'PENDING_PAYMENT',
          paymentStatus: 'PENDING',
          currency: quotation.currency,
          subtotal: total.toFixed(4),
          total: total.toFixed(4),
          ...delivery,
          notes: input.notes ?? null,
          items: [
            {
              productId: null,
              variantId: null,
              source: 'QUOTATION',
              productName: quotation.jewelryType ?? 'Custom jewelry',
              variantName: null,
              quantity: 1,
              unitPrice: total.toFixed(4),
              totalPrice: total.toFixed(4),
              currency: quotation.currency,
              customization: {
                customRequestId: quotation.customRequestId,
                jewelryType: quotation.jewelryType,
                description: quotation.description,
                customizationRequirements: quotation.customizationRequirements,
                notes: null,
              },
              snapshot,
            },
          ],
          payment: {
            method: input.paymentMethod as PaymentMethod,
            status: 'PENDING',
            amount: total.toFixed(4),
            currency: quotation.currency,
            provider: paymentService.providerName,
          },
          history: {
            fromStatus: null,
            toStatus: 'PENDING_PAYMENT',
            fromPaymentStatus: null,
            toPaymentStatus: 'PENDING',
            source: 'ORDER_CREATED',
            actorUserId: actor.id,
          },
        }))
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new ConflictError('Quotation has already been converted to an order')
        }

        throw error
      }

      const refreshed = await initializePayment(order)

      await notificationPublisher.publish({
        type: 'NEW_ORDER',
        orderId: refreshed.id,
        orderNumber: refreshed.orderNumber,
        customerId: refreshed.customerId,
        total: refreshed.total.toFixed(4),
        currency: refreshed.currency,
      })

      return toOrderDto(refreshed)
    },

    async list(actor, query) {
      return listOrders(isManager(actor), actor, query)
    },

    async listDashboard(query) {
      return (await listOrders(true, null, query)) as AdminOrderListDto
    },

    async getById(actor, id) {
      const order = await orders.findById(id)
      const manager = isManager(actor)

      if (!order) {
        throw new NotFoundError('Order not found')
      }

      if (manager) {
        return toAdminOrderDto(order)
      }

      const customer = await customerService.ensureForUser(actor)

      if (order.customerId !== customer.id) {
        throw new NotFoundError('Order not found')
      }

      return toOrderDto(order)
    },

    async getDashboardById(id) {
      return this.getAdminById(id)
    },

    async getAdminById(id) {
      const order = await orders.findById(id)

      if (!order) {
        throw new NotFoundError('Order not found')
      }

      return toAdminOrderDto(order)
    },

    async updateStatus(actor, id, input) {
      assertManager(actor)

      const order = await orders.findById(id)

      if (!order) {
        throw new NotFoundError('Order not found')
      }

      assertOrderTransition(order.status, input.status as OrderStatus)

      if (input.status === 'READY') {
        await production.assertOrderReady(id)
      }

      if (input.status === 'CONFIRMED' && order.paymentStatus !== 'PAID') {
        const latestPayment = order.payments.at(-1)

        if (!latestPayment || latestPayment.method !== 'PAYMENT_ON_PICKUP') {
          throw new ConflictError('Orders must be paid before confirmation')
        }
      }

      const updated = await orders.updateStatus(id, {
        status: input.status as OrderStatus,
        source: 'MANAGER',
        actorUserId: actor.id,
        reason: input.reason ?? null,
      })

      await publishStatusChange(updated)

      if (updated.status === 'CONFIRMED' || updated.status === 'IN_PRODUCTION') {
        await production.ensureTasksForOrder(id)

        return toAdminOrderDto((await orders.findById(id)) ?? updated)
      }

      return toAdminOrderDto(updated)
    },
  }
}
