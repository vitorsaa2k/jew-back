import { Hono } from 'hono'
import { successResponse } from '../../shared/http/response.ts'
import { createRequireAuth } from '../../shared/middleware/auth.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { parseJson, parseParams, parseQuery } from '../../shared/validation/validate.ts'
import type { SessionService } from '../auth/session.service.ts'
import type { NotificationService } from './notification.service.ts'
import {
  notificationIdParamSchema,
  notificationListQuerySchema,
  updateNotificationPreferencesSchema,
} from './notification.schemas.ts'

export interface NotificationRouteDeps {
  notificationService: NotificationService
  sessionService: SessionService
}

export function createNotificationRoutes({
  notificationService,
  sessionService,
}: NotificationRouteDeps) {
  const routes = new Hono<AppEnv>()

  routes.use('*', createRequireAuth(sessionService))

  routes.get('/preferences', async (c) => {
    const result = await notificationService.getPreferences(c.get('user'))

    return c.json(successResponse(result, 'Notification preferences retrieved successfully'))
  })

  routes.patch('/preferences', async (c) => {
    const input = await parseJson(c, updateNotificationPreferencesSchema)
    const result = await notificationService.updatePreferences(c.get('user'), input)

    return c.json(successResponse(result, 'Notification preferences updated successfully'))
  })

  routes.get('/', async (c) => {
    const query = parseQuery(c, notificationListQuerySchema)
    const result = await notificationService.list(c.get('user'), query)

    return c.json(successResponse(result, 'Notifications retrieved successfully'))
  })

  routes.post('/read-all', async (c) => {
    const result = await notificationService.markAllRead(c.get('user'))

    return c.json(successResponse(result, 'Notifications marked as read'))
  })

  routes.patch('/:id/read', async (c) => {
    const { id } = parseParams(c, notificationIdParamSchema)
    const notification = await notificationService.markRead(c.get('user'), id)

    return c.json(successResponse({ notification }, 'Notification marked as read'))
  })

  return routes
}
