import { Hono } from 'hono'
import { successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { createRequireAuth, createRequirePermission } from '../../shared/middleware/auth.ts'
import { PERMISSIONS } from '../../shared/auth/permissions.ts'
import { parseJson, parseParams, parseQuery } from '../../shared/validation/validate.ts'
import type { SessionService } from '../auth/session.service.ts'
import type { PricingRuleService } from './rule.service.ts'
import {
  createPricingRuleSchema,
  ruleIdParamSchema,
  ruleListQuerySchema,
  updatePricingRuleSchema,
} from './rule.schemas.ts'

export interface PricingRuleRouteDeps {
  ruleService: PricingRuleService
  sessionService: SessionService
}

export function createPricingRuleRoutes({ ruleService, sessionService }: PricingRuleRouteDeps) {
  const routes = new Hono<AppEnv>()
  const requireAuth = createRequireAuth(sessionService)
  const requireManage = createRequirePermission(PERMISSIONS.PRICING_MANAGE)

  routes.get('/rules', requireAuth, requireManage, async (c) => {
    const query = parseQuery(c, ruleListQuerySchema)
    const rules = await ruleService.list(query.includeInactive)

    return c.json(successResponse({ rules }, 'Pricing rules retrieved successfully'))
  })

  routes.get('/rules/:id', requireAuth, requireManage, async (c) => {
    const { id } = parseParams(c, ruleIdParamSchema)
    const rule = await ruleService.getById(id)

    return c.json(successResponse({ rule }, 'Pricing rule retrieved successfully'))
  })

  routes.post('/rules', requireAuth, requireManage, async (c) => {
    const input = await parseJson(c, createPricingRuleSchema)
    const rule = await ruleService.create(input)

    return c.json(successResponse({ rule }, 'Pricing rule created successfully'), 201)
  })

  routes.patch('/rules/:id', requireAuth, requireManage, async (c) => {
    const { id } = parseParams(c, ruleIdParamSchema)
    const input = await parseJson(c, updatePricingRuleSchema)
    const rule = await ruleService.update(id, input)

    return c.json(successResponse({ rule }, 'Pricing rule updated successfully'))
  })

  return routes
}
