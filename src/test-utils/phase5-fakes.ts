import { randomUUID } from 'node:crypto'
import { Decimal } from '../shared/money/money.ts'
import type {
  OrderEventSource,
  OrderStatus,
  PaymentStatus,
} from '../generated/prisma/enums.ts'
import type { OrderRepository } from '../modules/orders/order.repository.ts'
import type {
  CreateOrderData,
  CreateOrderItemData,
  CreatePricingSnapshotData,
  OrderListParams,
  OrderListResult,
  OrderRecord,
  UpdateOrderStatusData,
} from '../modules/orders/order.types.ts'
import type { PaymentRepository } from '../modules/payments/payment.repository.ts'
import type {
  ApplyPaymentEventData,
  ApplyPaymentEventResult,
  PaymentRecord,
  SetProviderDetailsData,
} from '../modules/payments/payment.types.ts'
import type { CreateOrderPaymentData } from '../modules/orders/order.types.ts'
import type { InMemoryCustomerRepository } from './phase4-fakes.ts'

function buildSnapshot(
  orderItemId: string,
  data: CreatePricingSnapshotData,
  createdAt: Date,
): OrderRecord['items'][number]['snapshot'] {
  return {
    id: randomUUID(),
    orderItemId,
    source: data.source,
    quantity: data.quantity,
    currency: data.currency,
    materialId: data.materialId ?? null,
    materialCode: data.materialCode ?? null,
    materialName: data.materialName ?? null,
    purityId: data.purityId ?? null,
    purityCode: data.purityCode ?? null,
    purityName: data.purityName ?? null,
    purityFactor: data.purityFactor ? new Decimal(data.purityFactor) : null,
    weightGrams: data.weightGrams ? new Decimal(data.weightGrams) : null,
    referencePricePerGram: data.referencePricePerGram
      ? new Decimal(data.referencePricePerGram)
      : null,
    referenceRateId: data.referenceRateId ?? null,
    referenceRateRecordedAt: data.referenceRateRecordedAt ?? null,
    materialCost: new Decimal(data.materialCost),
    laborCost: new Decimal(data.laborCost),
    additionalCosts: new Decimal(data.additionalCosts),
    discount: new Decimal(data.discount),
    materialLossAllowance: data.materialLossAllowance
      ? new Decimal(data.materialLossAllowance)
      : null,
    marginPercentage: data.marginPercentage ? new Decimal(data.marginPercentage) : null,
    manualAdjustment: new Decimal(data.manualAdjustment),
    baseCost: data.baseCost ? new Decimal(data.baseCost) : null,
    unroundedUnitPrice: data.unroundedUnitPrice ? new Decimal(data.unroundedUnitPrice) : null,
    unitPrice: new Decimal(data.unitPrice),
    totalPrice: new Decimal(data.totalPrice),
    finalPrice: new Decimal(data.finalPrice),
    pricingRuleId: data.pricingRuleId ?? null,
    pricingRuleName: data.pricingRuleName ?? null,
    pricingRuleVersion: data.pricingRuleVersion ?? null,
    createdAt,
  }
}

function buildItem(
  orderId: string,
  data: CreateOrderItemData,
  createdAt: Date,
): OrderRecord['items'][number] {
  const itemId = randomUUID()

  return {
    id: itemId,
    orderId,
    productId: data.productId ?? null,
    variantId: data.variantId ?? null,
    source: data.source,
    productName: data.productName,
    variantName: data.variantName ?? null,
    quantity: data.quantity,
    unitPrice: new Decimal(data.unitPrice),
    totalPrice: new Decimal(data.totalPrice),
    currency: data.currency,
    createdAt,
    customization: data.customization
      ? {
          id: randomUUID(),
          orderItemId: itemId,
          customRequestId: data.customization.customRequestId ?? null,
          jewelryType: data.customization.jewelryType ?? null,
          description: data.customization.description ?? null,
          size: data.customization.size ?? null,
          customizationRequirements:
            data.customization.customizationRequirements ?? null,
          notes: data.customization.notes ?? null,
          createdAt,
        }
      : null,
    snapshot: buildSnapshot(itemId, data.snapshot, createdAt),
  }
}

export class InMemoryPaymentRepository implements PaymentRepository {
  readonly records: PaymentRecord[] = []
  private orders: InMemoryOrderRepository | null = null

  bindOrders(orders: InMemoryOrderRepository): void {
    this.orders = orders
  }

  createForOrder(orderId: string, data: CreateOrderPaymentData, now: Date): PaymentRecord {
    const record: PaymentRecord = {
      id: randomUUID(),
      orderId,
      method: data.method,
      status: data.status,
      amount: new Decimal(data.amount),
      currency: data.currency,
      provider: data.provider,
      providerPaymentId: null,
      instructions: null,
      metadata: null,
      paidAt: null,
      failedAt: null,
      refundedAt: null,
      createdAt: now,
      updatedAt: now,
      events: [],
    }

    this.records.push(record)
    return record
  }

  async findById(id: string): Promise<PaymentRecord | null> {
    return this.records.find((record) => record.id === id) ?? null
  }

  async findByProviderPaymentId(
    provider: string,
    providerPaymentId: string,
  ): Promise<PaymentRecord | null> {
    return (
      this.records.find(
        (record) =>
          record.provider === provider && record.providerPaymentId === providerPaymentId,
      ) ?? null
    )
  }

  async hasProcessedEvent(providerEventId: string): Promise<boolean> {
    return this.hasEvent(providerEventId)
  }

  async setProviderDetails(
    id: string,
    data: SetProviderDetailsData,
  ): Promise<PaymentRecord> {
    const payment = this.records.find((record) => record.id === id)

    if (!payment) {
      throw new Error(`Payment ${id} not found`)
    }

    payment.providerPaymentId = data.providerPaymentId
    payment.instructions = data.instructions
    payment.metadata = data.metadata ?? null
    payment.updatedAt = data.occurredAt

    if (!this.hasEvent(data.eventId)) {
      payment.events.push({
        id: randomUUID(),
        paymentId: payment.id,
        providerEventId: data.eventId,
        type: 'PAYMENT_CREATED',
        payload: { providerPaymentId: data.providerPaymentId },
        createdAt: data.occurredAt,
      })
    }

    return payment
  }

  async applyEvent(data: ApplyPaymentEventData): Promise<ApplyPaymentEventResult> {
    if (this.hasEvent(data.providerEventId)) {
      return { duplicate: true }
    }

    const payment = this.records.find((record) => record.id === data.paymentId)

    if (!payment) {
      throw new Error(`Payment ${data.paymentId} not found`)
    }

    payment.status = data.paymentStatus
    payment.updatedAt = data.occurredAt

    if (data.paymentStatus === 'PAID') {
      payment.paidAt = data.occurredAt
    }

    if (data.paymentStatus === 'FAILED') {
      payment.failedAt = data.occurredAt
    }

    if (
      data.paymentStatus === 'REFUNDED' ||
      data.paymentStatus === 'PARTIALLY_REFUNDED'
    ) {
      payment.refundedAt = data.occurredAt
    }

    payment.events.push({
      id: randomUUID(),
      paymentId: payment.id,
      providerEventId: data.providerEventId,
      type: data.type,
      payload: data.payload ?? null,
      createdAt: data.occurredAt,
    })

    this.orders?.applyPaymentEvent(data.orderId, {
      paymentStatus: data.orderPaymentStatus,
      orderStatus: data.orderStatus,
      source: data.source,
      actorUserId: data.actorUserId ?? null,
      reason: data.reason ?? null,
      occurredAt: data.occurredAt,
    })

    return { duplicate: false }
  }

  private hasEvent(providerEventId: string): boolean {
    return this.records.some((record) =>
      record.events.some((event) => event.providerEventId === providerEventId),
    )
  }
}

export interface AppliedOrderPaymentEvent {
  paymentStatus: PaymentStatus
  orderStatus?: OrderStatus
  source: OrderEventSource
  actorUserId: string | null
  reason: string | null
  occurredAt: Date
}

export class InMemoryOrderRepository implements OrderRepository {
  readonly records: OrderRecord[] = []
  private payments: InMemoryPaymentRepository | null = null

  constructor(private readonly customers: InMemoryCustomerRepository) {}

  bindPayments(payments: InMemoryPaymentRepository): void {
    this.payments = payments
  }

  private hydrate(record: OrderRecord): OrderRecord {
    return {
      ...record,
      payments:
        this.payments?.records.filter((payment) => payment.orderId === record.id) ?? [],
    }
  }

  async findById(id: string): Promise<OrderRecord | null> {
    const record = this.records.find((order) => order.id === id)

    return record ? this.hydrate(record) : null
  }

  async findByQuotationId(quotationId: string): Promise<OrderRecord | null> {
    const record = this.records.find((order) => order.quotationId === quotationId) ?? null

    return record ? this.hydrate(record) : null
  }

  async findMany(params: OrderListParams): Promise<OrderListResult> {
    let items = [...this.records]

    if (params.customerId) {
      items = items.filter((order) => order.customerId === params.customerId)
    }

    if (params.status) {
      items = items.filter((order) => order.status === params.status)
    }

    if (params.paymentStatus) {
      items = items.filter((order) => order.paymentStatus === params.paymentStatus)
    }

    if (params.search) {
      const needle = params.search.toLowerCase()
      items = items.filter(
        (order) =>
          order.orderNumber.toLowerCase().includes(needle) ||
          order.customer.name.toLowerCase().includes(needle) ||
          order.customer.email.toLowerCase().includes(needle),
      )
    }

    if (params.from) {
      items = items.filter((order) => order.createdAt >= params.from!)
    }

    if (params.to) {
      items = items.filter((order) => order.createdAt <= params.to!)
    }

    items.sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())

    return {
      items: items
        .slice(params.skip, params.skip + params.take)
        .map((record) => this.hydrate(record)),
      total: items.length,
    }
  }

  async create(data: CreateOrderData): Promise<OrderRecord> {
    if (this.records.some((order) => order.orderNumber === data.orderNumber)) {
      throw new Error(`Order number ${data.orderNumber} already exists`)
    }

    if (
      data.quotationId &&
      this.records.some((order) => order.quotationId === data.quotationId)
    ) {
      throw new Error(`Quotation ${data.quotationId} already has an order`)
    }

    const customer = await this.customers.findById(data.customerId)

    if (!customer) {
      throw new Error(`Customer ${data.customerId} not found`)
    }

    const now = new Date()
    const id = randomUUID()
    const items = data.items.map((item) => buildItem(id, item, now))
    const record: OrderRecord = {
      id,
      orderNumber: data.orderNumber,
      customerId: customer.id,
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
      },
      quotationId: data.quotationId ?? null,
      quotation: null,
      status: data.status,
      paymentStatus: data.paymentStatus,
      currency: data.currency,
      subtotal: new Decimal(data.subtotal),
      total: new Decimal(data.total),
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
      createdAt: now,
      updatedAt: now,
      items,
      payments: [],
      statusHistory: [
        {
          id: randomUUID(),
          orderId: id,
          fromStatus: data.history.fromStatus ?? null,
          toStatus: data.history.toStatus,
          fromPaymentStatus: data.history.fromPaymentStatus ?? null,
          toPaymentStatus: data.history.toPaymentStatus,
          source: data.history.source,
          actorUserId: data.history.actorUserId ?? null,
          reason: data.history.reason ?? null,
          createdAt: now,
        },
      ],
    }

    this.records.push(record)
    this.payments?.createForOrder(id, data.payment, now)

    return this.hydrate(record)
  }

  async updateStatus(id: string, data: UpdateOrderStatusData): Promise<OrderRecord> {
    const record = this.records.find((order) => order.id === id)

    if (!record) {
      throw new Error(`Order ${id} not found`)
    }

    record.statusHistory.push({
      id: randomUUID(),
      orderId: id,
      fromStatus: record.status,
      toStatus: data.status,
      fromPaymentStatus: record.paymentStatus,
      toPaymentStatus: record.paymentStatus,
      source: data.source,
      actorUserId: data.actorUserId,
      reason: data.reason ?? null,
      createdAt: new Date(),
    })
    record.status = data.status
    record.updatedAt = new Date()

    return this.hydrate(record)
  }

  applyPaymentEvent(orderId: string, event: AppliedOrderPaymentEvent): void {
    const record = this.records.find((order) => order.id === orderId)

    if (!record) {
      throw new Error(`Order ${orderId} not found`)
    }

    const nextStatus = event.orderStatus ?? record.status

    if (
      record.status !== nextStatus ||
      record.paymentStatus !== event.paymentStatus
    ) {
      record.statusHistory.push({
        id: randomUUID(),
        orderId,
        fromStatus: record.status,
        toStatus: nextStatus,
        fromPaymentStatus: record.paymentStatus,
        toPaymentStatus: event.paymentStatus,
        source: event.source,
        actorUserId: event.actorUserId,
        reason: event.reason,
        createdAt: event.occurredAt,
      })
    }

    record.status = nextStatus
    record.paymentStatus = event.paymentStatus
    record.updatedAt = event.occurredAt
  }
}
