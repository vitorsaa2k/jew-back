import { z } from 'zod'
import { NOTIFICATION_TYPES } from './notification.types.ts'

export const notificationListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    unreadOnly: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .strict()

export const notificationIdParamSchema = z
  .object({
    id: z.uuid('Notification id must be a valid UUID'),
  })
  .strict()

const preferenceInputSchema = z
  .object({
    type: z.enum(NOTIFICATION_TYPES),
    emailEnabled: z.boolean().optional(),
    whatsappEnabled: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) => value.emailEnabled !== undefined || value.whatsappEnabled !== undefined,
    'At least one preference field is required',
  )

export const updateNotificationPreferencesSchema = z
  .object({
    preferences: z.array(preferenceInputSchema).min(1).max(NOTIFICATION_TYPES.length),
  })
  .strict()

export type NotificationListQuery = z.output<typeof notificationListQuerySchema>
export type UpdateNotificationPreferencesBody = z.output<
  typeof updateNotificationPreferencesSchema
>
