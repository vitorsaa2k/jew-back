import { Hono } from 'hono'
import { successResponse } from '../../shared/http/response.ts'

export const healthRoutes = new Hono()

healthRoutes.get('/', (c) => {
  return c.json(
    successResponse(
      {
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      },
      'Service is healthy',
    ),
  )
})
