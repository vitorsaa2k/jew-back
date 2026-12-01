import { z } from 'zod'

const nameSchema = z.string().trim().min(2).max(100)
const emailSchema = z.email().max(254)

export const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: z.string().min(8).max(128),
  })
  .strict()

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(128),
  })
  .strict()

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
