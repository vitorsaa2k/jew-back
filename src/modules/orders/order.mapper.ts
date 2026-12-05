import { decimalToApi, moneyToApi } from '../../shared/money/money.ts'
import { toAdminOrderPaymentDto, toOrderPaymentDto } from '../payments/payment.mapper.ts'
import type {
  AdminOrderDto,
  AdminOrderItemDto,
  AdminPricingSnapshotDto,
  OrderDeliveryDto,
  OrderDto,
  OrderItemDto,
  OrderRecord,
  PricingSnapshotRecord,
} from './order.types.ts'

function toDelivery(record: OrderRecord): OrderDeliveryDto | null {
  if (record.deliveryMethod !== 'DELIVERY') {
    return null
  }

  return {
    recipientName: record.deliveryRecipient ?? '',
    phone: record.deliveryPhone ?? '',
    street: record.deliveryStreet ?? '',
    number: record.deliveryNumber ?? '',
    complement: record.deliveryComplement,
    neighborhood: record.deliveryNeighborhood ?? '',
    city: record.deliveryCity ?? '',
    state: record.deliveryState ?? '',
    postalCode: record.deliveryPostalCode ?? '',
    country: record.deliveryCountry,
  }
}

function toOrderItemDto(item: OrderRecord['items'][number]): OrderItemDto {
  return {
    id: item.id,
    productName: item.productName,
    variantName: item.variantName,
    quantity: item.quantity,
    unitPrice: moneyToApi(item.unitPrice, item.currency),
    totalPrice: moneyToApi(item.totalPrice, item.currency),
    currency: item.currency,
    customization: item.customization
      ? {
          jewelryType: item.customization.jewelryType,
          description: item.customization.description,
          size: item.customization.size,
          customizationRequirements: item.customization.customizationRequirements,
          notes: item.customization.notes,
        }
      : null,
  }
}

function toAdminSnapshot(snapshot: PricingSnapshotRecord): AdminPricingSnapshotDto {
  return {
    source: snapshot.source,
    quantity: snapshot.quantity,
    currency: snapshot.currency,
    materialId: snapshot.materialId,
    materialCode: snapshot.materialCode,
    materialName: snapshot.materialName,
    purityId: snapshot.purityId,
    purityCode: snapshot.purityCode,
    purityName: snapshot.purityName,
    purityFactor: snapshot.purityFactor ? decimalToApi(snapshot.purityFactor, 4) : null,
    weightGrams: snapshot.weightGrams ? decimalToApi(snapshot.weightGrams, 4) : null,
    referencePricePerGram: snapshot.referencePricePerGram
      ? decimalToApi(snapshot.referencePricePerGram, 4)
      : null,
    referenceRateId: snapshot.referenceRateId,
    referenceRateRecordedAt: snapshot.referenceRateRecordedAt,
    materialCost: decimalToApi(snapshot.materialCost, 4),
    laborCost: decimalToApi(snapshot.laborCost, 4),
    additionalCosts: decimalToApi(snapshot.additionalCosts, 4),
    discount: decimalToApi(snapshot.discount, 4),
    materialLossAllowance: snapshot.materialLossAllowance
      ? decimalToApi(snapshot.materialLossAllowance, 4)
      : null,
    marginPercentage: snapshot.marginPercentage
      ? decimalToApi(snapshot.marginPercentage, 4)
      : null,
    manualAdjustment: decimalToApi(snapshot.manualAdjustment, 4),
    baseCost: snapshot.baseCost ? decimalToApi(snapshot.baseCost, 4) : null,
    unroundedUnitPrice: snapshot.unroundedUnitPrice
      ? decimalToApi(snapshot.unroundedUnitPrice, 4)
      : null,
    unitPrice: decimalToApi(snapshot.unitPrice, 4),
    totalPrice: decimalToApi(snapshot.totalPrice, 4),
    finalPrice: decimalToApi(snapshot.finalPrice, 4),
    pricingRuleId: snapshot.pricingRuleId,
    pricingRuleName: snapshot.pricingRuleName,
    pricingRuleVersion: snapshot.pricingRuleVersion,
    createdAt: snapshot.createdAt,
  }
}

function toAdminOrderItemDto(item: OrderRecord['items'][number]): AdminOrderItemDto {
  return {
    id: item.id,
    productId: item.productId,
    variantId: item.variantId,
    source: item.source,
    productName: item.productName,
    variantName: item.variantName,
    quantity: item.quantity,
    unitPrice: moneyToApi(item.unitPrice, item.currency),
    totalPrice: moneyToApi(item.totalPrice, item.currency),
    currency: item.currency,
    customization: item.customization
      ? {
          id: item.customization.id,
          customRequestId: item.customization.customRequestId,
          jewelryType: item.customization.jewelryType,
          description: item.customization.description,
          size: item.customization.size,
          customizationRequirements: item.customization.customizationRequirements,
          notes: item.customization.notes,
        }
      : null,
    snapshot: item.snapshot ? toAdminSnapshot(item.snapshot) : null,
  }
}

function toOrderBase(
  order: OrderRecord,
): Omit<OrderDto, 'items' | 'payment' | 'statusHistory'> {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    currency: order.currency,
    subtotal: moneyToApi(order.subtotal, order.currency),
    total: moneyToApi(order.total, order.currency),
    deliveryMethod: order.deliveryMethod,
    delivery: toDelivery(order),
    notes: order.notes,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  }
}

export function toOrderDto(order: OrderRecord): OrderDto {
  const latestPayment = order.payments.at(-1) ?? null

  return {
    ...toOrderBase(order),
    items: order.items.map(toOrderItemDto),
    payment: latestPayment ? toOrderPaymentDto(latestPayment) : null,
    statusHistory: order.statusHistory.map((history) => ({
      fromStatus: history.fromStatus,
      toStatus: history.toStatus,
      fromPaymentStatus: history.fromPaymentStatus,
      toPaymentStatus: history.toPaymentStatus,
      createdAt: history.createdAt,
    })),
  }
}

export function toAdminOrderDto(order: OrderRecord): AdminOrderDto {
  return {
    ...toOrderBase(order),
    customer: order.customer,
    quotationId: order.quotationId,
    items: order.items.map(toAdminOrderItemDto),
    payments: order.payments.map(toAdminOrderPaymentDto),
    statusHistory: order.statusHistory.map((history) => ({
      id: history.id,
      fromStatus: history.fromStatus,
      toStatus: history.toStatus,
      fromPaymentStatus: history.fromPaymentStatus,
      toPaymentStatus: history.toPaymentStatus,
      source: history.source,
      actorUserId: history.actorUserId,
      reason: history.reason,
      createdAt: history.createdAt,
    })),
  }
}
