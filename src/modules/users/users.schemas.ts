import { z } from 'zod'

const nameSchema = z.string().trim().min(2).max(100)
const emailSchema = z.email().max(254)

export const staffRoleSchema = z.enum(['MANAGER', 'EMPLOYEE'])

export const createEmployeeSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: z.string().min(8).max(128),
    role: staffRoleSchema.default('EMPLOYEE'),
  })
  .strict()

export const listEmployeesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  isActive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
})

export const updateEmployeeSchema = z
  .object({
    name: nameSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.isActive !== undefined, {
    message: 'At least one field must be provided',
  })

export const employeeIdParamSchema = z.object({
  id: z.uuid(),
})

export type CreateEmployeeBody = z.infer<typeof createEmployeeSchema>
export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>
export type UpdateEmployeeBody = z.infer<typeof updateEmployeeSchema>
