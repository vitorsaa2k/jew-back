import { z } from 'zod'

const nameSchema = z.string().trim().min(2).max(200)
const emailSchema = z.email().max(254)
const phoneSchema = z.string().trim().min(1).max(30)
const streetSchema = z.string().trim().min(1).max(200)
const numberSchema = z.string().trim().min(1).max(20)
const complementSchema = z.string().trim().max(100)
const neighborhoodSchema = z.string().trim().min(1).max(100)
const citySchema = z.string().trim().min(1).max(100)
const stateSchema = z.string().trim().min(1).max(60)
const postalCodeSchema = z.string().trim().min(1).max(20)
const countrySchema = z.string().trim().min(1).max(60)

const addressFields = {
  street: streetSchema.optional(),
  number: numberSchema.optional(),
  complement: complementSchema.optional(),
  neighborhood: neighborhoodSchema.optional(),
  city: citySchema.optional(),
  state: stateSchema.optional(),
  postalCode: postalCodeSchema.optional(),
  country: countrySchema.optional(),
}

const nullableAddressFields = {
  street: streetSchema.nullable().optional(),
  number: numberSchema.nullable().optional(),
  complement: complementSchema.nullable().optional(),
  neighborhood: neighborhoodSchema.nullable().optional(),
  city: citySchema.nullable().optional(),
  state: stateSchema.nullable().optional(),
  postalCode: postalCodeSchema.nullable().optional(),
  country: countrySchema.nullable().optional(),
}

export const customerIdParamSchema = z.object({
  id: z.uuid(),
})

export const customerListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(200).optional(),
})

export const createCustomerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    phone: phoneSchema.optional(),
    ...addressFields,
  })
  .strict()

export const updateCustomerSchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    phone: phoneSchema.nullable().optional(),
    ...nullableAddressFields,
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.email !== undefined ||
      value.phone !== undefined ||
      value.street !== undefined ||
      value.number !== undefined ||
      value.complement !== undefined ||
      value.neighborhood !== undefined ||
      value.city !== undefined ||
      value.state !== undefined ||
      value.postalCode !== undefined ||
      value.country !== undefined,
    { message: 'At least one field must be provided' },
  )

export const updateSelfCustomerSchema = z
  .object({
    phone: phoneSchema.nullable().optional(),
    ...nullableAddressFields,
  })
  .strict()
  .refine(
    (value) =>
      value.phone !== undefined ||
      value.street !== undefined ||
      value.number !== undefined ||
      value.complement !== undefined ||
      value.neighborhood !== undefined ||
      value.city !== undefined ||
      value.state !== undefined ||
      value.postalCode !== undefined ||
      value.country !== undefined,
    { message: 'At least one field must be provided' },
  )

export type CreateCustomerBody = z.infer<typeof createCustomerSchema>
export type UpdateCustomerBody = z.infer<typeof updateCustomerSchema>
export type UpdateSelfCustomerBody = z.infer<typeof updateSelfCustomerSchema>
export type CustomerListQuery = z.infer<typeof customerListQuerySchema>
