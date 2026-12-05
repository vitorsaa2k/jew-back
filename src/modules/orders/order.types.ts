import type { Decimal } from '../../shared/money/money.ts'
import type {
  DeliveryMethod,
  OrderEventSource,
  OrderItemSource,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PricingSnapshotSource,
} from '../../generated/prisma/enums.ts'
import type { PaymentRecord } from '../payments/payment.types.ts'

export interface OrderCustomerSummary {
  id: string
  name: string
  email: string
  phone: string | null
}

export interface OrderQuotationSummary {
  id: string
  status: string
}

export interface OrderCustomizationRecord {
  id: string
  orderItemId: string
  customRequestId: string | null
  jewelryType: string | null
  description: string | null
  size: string | null
  customizationRequirements: string | null
  notes: string | null
  createdAt: Date
}

export interface PricingSnapshotRecord {
  id: string
  orderItemId: string
  source: PricingSnapshotSource
  quantity: number
  currency: string
  materialId: string | null
  materialCode: string | null
  materialName: string | null
  purityId: string | null
  purityCode: string | null
  purityName: string | null
  purityFactor: Decimal | null
  weightGrams: Decimal | null
  referencePricePerGram: Decimal | null
  referenceRateId: string | null
  referenceRateRecordedAt: Date | null
  materialCost: Decimal
  laborCost: Decimal
  additionalCosts: Decimal
  discount: Decimal
  materialLossAllowance: Decimal | null
  marginPercentage: Decimal | null
  manualAdjustment: Decimal
  baseCost: Decimal | null
  unroundedUnitPrice: Decimal | null
  unitPrice: Decimal
  totalPrice: Decimal
  finalPrice: Decimal
  pricingRuleId: string | null
  pricingRuleName: string | null
  pricingRuleVersion: number | null
  createdAt: Date
}

export interface OrderItemRecord {
  id: string
  orderId: string
  productId: string | null
  variantId: string | null
  source: OrderItemSource
  productName: string
  variantName: string | null
  quantity: number
  unitPrice: Decimal
  totalPrice: Decimal
  currency: string
  createdAt: Date
  customization: OrderCustomizationRecord | null
  snapshot: PricingSnapshotRecord | null
}

export interface OrderStatusHistoryRecord {
  id: string
  orderId: string
  fromStatus: OrderStatus | null
  toStatus: OrderStatus | null
  fromPaymentStatus: PaymentStatus | null
  toPaymentStatus: PaymentStatus | null
  source: OrderEventSource
  actorUserId: string | null
  reason: string | null
  createdAt: Date
}

export interface OrderRecord {
  id: string
  orderNumber: string
  customerId: string
  customer: OrderCustomerSummary
  quotationId: string | null
  quotation: OrderQuotationSummary | null
  status: OrderStatus
  paymentStatus: PaymentStatus
  currency: string
  subtotal: Decimal
  total: Decimal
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
  notes: string | null
  createdAt: Date
  updatedAt: Date
  items: OrderItemRecord[]
  payments: PaymentRecord[]
  statusHistory: OrderStatusHistoryRecord[]
}

export interface CreateOrderCustomizationData {
  customRequestId?: string | null
  jewelryType?: string | null
  description?: string | null
  size?: string | null
  customizationRequirements?: string | null
  notes?: string | null
}

export interface CreatePricingSnapshotData {
  source: PricingSnapshotSource
  quantity: number
  currency: string
  materialId?: string | null
  materialCode?: string | null
  materialName?: string | null
  purityId?: string | null
  purityCode?: string | null
  purityName?: string | null
  purityFactor?: string | null
  weightGrams?: string | null
  referencePricePerGram?: string | null
  referenceRateId?: string | null
  referenceRateRecordedAt?: Date | null
  materialCost: string
  laborCost: string
  additionalCosts: string
  discount: string
  materialLossAllowance?: string | null
  marginPercentage?: string | null
  manualAdjustment: string
  baseCost?: string | null
  unroundedUnitPrice?: string | null
  unitPrice: string
  totalPrice: string
  finalPrice: string
  pricingRuleId?: string | null
  pricingRuleName?: string | null
  pricingRuleVersion?: number | null
}

export interface CreateOrderItemData {
  productId?: string | null
  variantId?: string | null
  source: OrderItemSource
  productName: string
  variantName?: string | null
  quantity: number
  unitPrice: string
  totalPrice: string
  currency: string
  customization?: CreateOrderCustomizationData | null
  snapshot: CreatePricingSnapshotData
}

export interface CreateOrderPaymentData {
  method: PaymentMethod
  status: PaymentStatus
  amount: string
  currency: string
  provider: string
}

export interface CreateOrderHistoryData {
  fromStatus?: OrderStatus | null
  toStatus: OrderStatus
  fromPaymentStatus?: PaymentStatus | null
  toPaymentStatus: PaymentStatus
  source: OrderEventSource
  actorUserId?: string | null
  reason?: string | null
}

export interface CreateOrderData {
  orderNumber: string
  customerId: string
  quotationId?: string | null
  status: OrderStatus
  paymentStatus: PaymentStatus
  currency: string
  subtotal: string
  total: string
  deliveryMethod: DeliveryMethod
  deliveryRecipient?: string | null
  deliveryPhone?: string | null
  deliveryStreet?: string | null
  deliveryNumber?: string | null
  deliveryComplement?: string | null
  deliveryNeighborhood?: string | null
  deliveryCity?: string | null
  deliveryState?: string | null
  deliveryPostalCode?: string | null
  deliveryCountry?: string | null
  notes?: string | null
  items: CreateOrderItemData[]
  payment: CreateOrderPaymentData
  history: CreateOrderHistoryData
}

export interface UpdateOrderStatusData {
  status: OrderStatus
  source: OrderEventSource
  actorUserId: string | null
  reason?: string | null
}

export interface OrderListParams {
  skip: number
  take: number
  customerId?: string
  status?: OrderStatus
  paymentStatus?: PaymentStatus
  search?: string
  from?: Date
  to?: Date
}

export interface OrderListResult {
  items: OrderRecord[]
  total: number
}

export interface OrderDeliveryDto {
  recipientName: string
  phone: string
  street: string
  number: string
  complement: string | null
  neighborhood: string
  city: string
  state: string
  postalCode: string
  country: string | null
}

export interface OrderCustomizationDto {
  jewelryType: string | null
  description: string | null
  size: string | null
  customizationRequirements: string | null
  notes: string | null
}

export interface OrderItemDto {
  id: string
  productName: string
  variantName: string | null
  quantity: number
  unitPrice: string
  totalPrice: string
  currency: string
  customization: OrderCustomizationDto | null
}

export interface OrderPaymentDto {
  id: string
  method: PaymentMethod
  status: PaymentStatus
  amount: string
  currency: string
  instructions: unknown
  paidAt: Date | null
  failedAt: Date | null
  refundedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export interface OrderHistoryDto {
  fromStatus: OrderStatus | null
  toStatus: OrderStatus | null
  fromPaymentStatus: PaymentStatus | null
  toPaymentStatus: PaymentStatus | null
  createdAt: Date
}

export interface OrderDto {
  id: string
  orderNumber: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  currency: string
  subtotal: string
  total: string
  deliveryMethod: DeliveryMethod
  delivery: OrderDeliveryDto | null
  notes: string | null
  items: OrderItemDto[]
  payment: OrderPaymentDto | null
  statusHistory: OrderHistoryDto[]
  createdAt: Date
  updatedAt: Date
}

export interface AdminPricingSnapshotDto {
  source: PricingSnapshotSource
  quantity: number
  currency: string
  materialId: string | null
  materialCode: string | null
  materialName: string | null
  purityId: string | null
  purityCode: string | null
  purityName: string | null
  purityFactor: string | null
  weightGrams: string | null
  referencePricePerGram: string | null
  referenceRateId: string | null
  referenceRateRecordedAt: Date | null
  materialCost: string
  laborCost: string
  additionalCosts: string
  discount: string
  materialLossAllowance: string | null
  marginPercentage: string | null
  manualAdjustment: string
  baseCost: string | null
  unroundedUnitPrice: string | null
  unitPrice: string
  totalPrice: string
  finalPrice: string
  pricingRuleId: string | null
  pricingRuleName: string | null
  pricingRuleVersion: number | null
  createdAt: Date
}

export interface AdminOrderItemDto extends Omit<OrderItemDto, 'customization'> {
  productId: string | null
  variantId: string | null
  source: OrderItemSource
  customization: (OrderCustomizationDto & { id: string; customRequestId: string | null }) | null
  snapshot: AdminPricingSnapshotDto | null
}

export interface AdminOrderPaymentDto extends OrderPaymentDto {
  provider: string
  providerPaymentId: string | null
  metadata: unknown
}

export interface AdminOrderHistoryDto extends OrderHistoryDto {
  id: string
  source: OrderEventSource
  actorUserId: string | null
  reason: string | null
}

export interface AdminOrderDto extends Omit<
  OrderDto,
  'items' | 'payment' | 'statusHistory'
> {
  customer: OrderCustomerSummary
  quotationId: string | null
  items: AdminOrderItemDto[]
  payments: AdminOrderPaymentDto[]
  statusHistory: AdminOrderHistoryDto[]
}

export interface OrderPagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface OrderListDto {
  items: OrderDto[]
  pagination: OrderPagination
}

export interface AdminOrderListDto {
  items: AdminOrderDto[]
  pagination: OrderPagination
}
