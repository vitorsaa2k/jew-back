import { z } from 'zod'

export const calculatePriceSchema = z
  .object({
    productVariantId: z.uuid(),
    quantity: z.number().int().min(1).max(100).default(1),
  })
  .strict()

export type CalculatePriceBody = z.infer<typeof calculatePriceSchema>
