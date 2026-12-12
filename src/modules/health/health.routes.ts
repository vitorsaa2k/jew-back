import { Hono } from 'hono'
import { ERROR_CODES } from '../../shared/errors/app-error.ts'
import { errorResponse, successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import type { ReadinessService } from './readiness.service.ts'

export interface HealthRouteDeps {
  readinessService: ReadinessService
}

export function createHealthRoutes({ readinessService }: HealthRouteDeps) {
  const routes = new Hono<AppEnv>()

  routes.get('/', (c) => {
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

  routes.get('/ready', async (c) => {
    const result = await readinessService.check()

    if (!result.ready) {
      const details = (Object.entries(result.checks) as [string, string][])
        .filter(([, status]) => status === 'down')
        .map(([path]) => ({
          path,
          message: 'Dependency is unavailable',
          code: ERROR_CODES.SERVICE_UNAVAILABLE,
        }))

      return c.json(
        errorResponse(
          ERROR_CODES.SERVICE_UNAVAILABLE,
          'Service is not ready',
          details,
        ),
        503,
      )
    }

    return c.json(successResponse(result, 'Service is ready'))
  })

  return routes
}
