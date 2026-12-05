import { z } from 'zod'

export const orderStatusSchema = z.enum([
  'PENDING_PAYMENT',
  'CONFIRMED',
  'IN_PRODUCTION',
  'READY',
  'DELIVERED',
  'CANCELLED',
])

export const paymentStatusSchema = z.enum([
  'PENDING',
  'PAID',
  'FAILED',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
])

export const paymentMethodSchema = z.enum(['PIX', 'CREDIT_CARD', 'PAYMENT_ON_PICKUP'])

export const deliveryAddressSchema = z
  .object({
    recipientName: z.string().trim().min(2).max(200),
    phone: z.string().trim().min(5).max(40),
    street: z.string().trim().min(2).max(200),
    number: z.string().trim().min(1).max(30),
    complement: z.string().trim().max(100).optional(),
    neighborhood: z.string().trim().min(2).max(100),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().min(3).max(20),
    country: z.string().trim().max(100).optional(),
  })
  .strict()

export const deliverySchema = z.discriminatedUnion('method', [
  z.object({ method: z.literal('PICKUP') }).strict(),
  z
    .object({
      method: z.literal('DELIVERY'),
      address: deliveryAddressSchema,
    })
    .strict(),
])

export const orderIdParamSchema = z.object({
  id: z.uuid(),
})

export const orderItemInputSchema = z
  .object({
    variantId: z.uuid(),
    quantity: z.number().int().min(1).max(100).default(1),
    size: z.string().trim().min(1).max(50).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict()

function validatePickupPayment(
  value: { delivery: { method: 'PICKUP' | 'DELIVERY' }; paymentMethod: string },
  ctx: z.RefinementCtx,
): void {
  if (value.paymentMethod === 'PAYMENT_ON_PICKUP' && value.delivery.method !== 'PICKUP') {
    ctx.addIssue({
      code: 'custom',
      path: ['paymentMethod'],
      message: 'Payment on pickup requires the pickup delivery method',
    })
  }
}

export const createOrderSchema = z
  .object({
    items: z.array(orderItemInputSchema).min(1).max(50),
    delivery: deliverySchema,
    paymentMethod: paymentMethodSchema,
    notes: z.string().trim().max(2000).optional(),
  })
  .strict()
  .superRefine(validatePickupPayment)

export const orderFromQuotationSchema = z
  .object({
    quotationId: z.uuid(),
    delivery: deliverySchema,
    paymentMethod: paymentMethodSchema,
    notes: z.string().trim().max(2000).optional(),
  })
  .strict()
  .superRefine(validatePickupPayment)

export const orderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: orderStatusSchema.optional(),
  paymentStatus: paymentStatusSchema.optional(),
  customerId: z.uuid().optional(),
  search: z.string().trim().min(1).max(200).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
})

export const updateOrderStatusSchema = z
  .object({
    status: orderStatusSchema,
    reason: z.string().trim().max(500).optional(),
  })
  .strict()

export type CreateOrderBody = z.infer<typeof createOrderSchema>
export type OrderFromQuotationBody = z.infer<typeof orderFromQuotationSchema>
export type OrderListQuery = z.infer<typeof orderListQuerySchema>
export type UpdateOrderStatusBody = z.infer<typeof updateOrderStatusSchema>
