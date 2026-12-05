import type {
  CreateOrderData,
  OrderListParams,
  OrderListResult,
  OrderRecord,
  UpdateOrderStatusData,
} from './order.types.ts'

export interface OrderRepository {
  create(data: CreateOrderData): Promise<OrderRecord>
  findById(id: string): Promise<OrderRecord | null>
  findByQuotationId(quotationId: string): Promise<OrderRecord | null>
  findMany(params: OrderListParams): Promise<OrderListResult>
  updateStatus(id: string, data: UpdateOrderStatusData): Promise<OrderRecord>
}
