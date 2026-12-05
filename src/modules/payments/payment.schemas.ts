import { z } from 'zod'

export const paymentIdParamSchema = z.object({
  id: z.uuid(),
})

export const confirmManualPaymentSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .strict()

export type ConfirmManualPaymentBody = z.infer<typeof confirmManualPaymentSchema>
