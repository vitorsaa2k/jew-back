import { Hono } from 'hono'
import { successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { createRequireAuth, createRequirePermission } from '../../shared/middleware/auth.ts'
import { PERMISSIONS } from '../../shared/auth/permissions.ts'
import { parseJson, parseQuery } from '../../shared/validation/validate.ts'
import type { SessionService } from '../auth/session.service.ts'
import type { MetalRateSyncService } from './metal-rate-sync.service.ts'
import type { MetalRateService } from './rate.service.ts'
import { createMetalRateSchema, listMetalRatesQuerySchema } from './rate.schemas.ts'

export interface MetalRateRouteDeps {
  rateService: MetalRateService
  metalRateSyncService: MetalRateSyncService
  sessionService: SessionService
}

export function createMetalRateRoutes({
  rateService,
  metalRateSyncService,
  sessionService,
}: MetalRateRouteDeps) {
  const routes = new Hono<AppEnv>()
  const requireAuth = createRequireAuth(sessionService)
  const requireManage = createRequirePermission(PERMISSIONS.PRICING_MANAGE)

  routes.get('/rates', requireAuth, requireManage, async (c) => {
    const query = parseQuery(c, listMetalRatesQuerySchema)
    const result = await rateService.list(query)

    return c.json(successResponse(result, 'Metal rates retrieved successfully'))
  })

  routes.post('/rates/sync', requireAuth, requireManage, async (c) => {
    const result = await metalRateSyncService.sync()

    return c.json(successResponse(result, 'Metal rate synchronization completed'))
  })

  routes.post('/rates', requireAuth, requireManage, async (c) => {
    const input = await parseJson(c, createMetalRateSchema)
    const rate = await rateService.create(input)

    return c.json(successResponse({ rate }, 'Metal rate recorded successfully'), 201)
  })

  return routes
}
