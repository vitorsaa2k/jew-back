import { z } from 'zod'

export const productionTaskStatusSchema = z.enum([
  'WAITING',
  'ASSIGNED',
  'IN_PROGRESS',
  'QUALITY_CHECK',
  'COMPLETED',
  'BLOCKED',
])

export const productionPrioritySchema = z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT'])

export const productionTaskIdParamSchema = z.object({
  id: z.uuid(),
})

export const productionTaskAttachmentParamSchema = z.object({
  id: z.uuid(),
  attachmentId: z.uuid(),
})

export const productionTaskListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: productionTaskStatusSchema.optional(),
  priority: productionPrioritySchema.optional(),
  assignedToUserId: z.uuid().optional(),
  orderId: z.uuid().optional(),
  search: z.string().trim().min(1).max(200).optional(),
  dueFrom: z.coerce.date().optional(),
  dueTo: z.coerce.date().optional(),
})

export const employeeTaskListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: productionTaskStatusSchema.optional(),
  priority: productionPrioritySchema.optional(),
})

export const productionActivityListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(100),
})

export const assignProductionTaskSchema = z
  .object({
    employeeId: z.uuid(),
  })
  .strict()

export const updateProductionTaskSchema = z
  .object({
    priority: productionPrioritySchema.optional(),
    dueDate: z.coerce.date().nullable().optional(),
    productionInstructions: z.string().trim().max(5000).nullable().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.priority !== undefined ||
      value.dueDate !== undefined ||
      value.productionInstructions !== undefined,
    { message: 'At least one field must be provided' },
  )

export const updateProductionTaskStatusSchema = z
  .object({
    status: productionTaskStatusSchema,
    note: z.string().trim().max(500).optional(),
  })
  .strict()

export const createProductionActivitySchema = z
  .object({
    type: z.enum(['NOTE', 'PROBLEM']),
    description: z.string().trim().min(1).max(2000),
  })
  .strict()

export type ProductionTaskListQuery = z.infer<typeof productionTaskListQuerySchema>
export type EmployeeTaskListQuery = z.infer<typeof employeeTaskListQuerySchema>
export type ProductionActivityListQuery = z.infer<typeof productionActivityListQuerySchema>
export type AssignProductionTaskBody = z.infer<typeof assignProductionTaskSchema>
export type UpdateProductionTaskBody = z.infer<typeof updateProductionTaskSchema>
export type UpdateProductionTaskStatusBody = z.infer<typeof updateProductionTaskStatusSchema>
export type CreateProductionActivityBody = z.infer<typeof createProductionActivitySchema>
