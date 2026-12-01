import { Hono } from 'hono'
import type { Context } from 'hono'
import { successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import {
  createOptionalAuth,
  createRequireAuth,
  createRequirePermission,
} from '../../shared/middleware/auth.ts'
import { hasPermission, PERMISSIONS } from '../../shared/auth/permissions.ts'
import { ForbiddenError } from '../../shared/errors/app-error.ts'
import { parseJson, parseParams, parseQuery } from '../../shared/validation/validate.ts'
import type { SessionService } from '../auth/session.service.ts'
import type { MaterialService } from './material.service.ts'
import {
  createMaterialPuritySchema,
  createMaterialSchema,
  materialIdParamSchema,
  materialListQuerySchema,
  materialPurityParamsSchema,
  updateMaterialPuritySchema,
  updateMaterialSchema,
} from './material.schemas.ts'

export interface MaterialRouteDeps {
  materialService: MaterialService
  sessionService: SessionService
}

export function createMaterialRoutes({ materialService, sessionService }: MaterialRouteDeps) {
  const routes = new Hono<AppEnv>()
  const optionalAuth = createOptionalAuth(sessionService)
  const requireAuth = createRequireAuth(sessionService)
  const requireManage = createRequirePermission(PERMISSIONS.MATERIALS_MANAGE)

  function assertCanViewInactive(c: Context<AppEnv>) {
    const user = c.get('optionalUser')

    if (!user || !hasPermission(user.role, PERMISSIONS.MATERIALS_MANAGE)) {
      throw new ForbiddenError('You do not have permission to view inactive materials')
    }
  }

  routes.get('/', optionalAuth, async (c) => {
    const query = parseQuery(c, materialListQuerySchema)

    if (query.includeInactive) {
      assertCanViewInactive(c)
    }

    const materials = await materialService.list(query.includeInactive)

    return c.json(successResponse({ materials }, 'Materials retrieved successfully'))
  })

  routes.get('/:id', optionalAuth, async (c) => {
    const { id } = parseParams(c, materialIdParamSchema)
    const query = parseQuery(c, materialListQuerySchema)

    if (query.includeInactive) {
      assertCanViewInactive(c)
    }

    const material = await materialService.getById(id, query.includeInactive)

    return c.json(successResponse({ material }, 'Material retrieved successfully'))
  })

  routes.post('/', requireAuth, requireManage, async (c) => {
    const input = await parseJson(c, createMaterialSchema)
    const material = await materialService.create(input)

    return c.json(successResponse({ material }, 'Material created successfully'), 201)
  })

  routes.patch('/:id', requireAuth, requireManage, async (c) => {
    const { id } = parseParams(c, materialIdParamSchema)
    const input = await parseJson(c, updateMaterialSchema)
    const material = await materialService.update(id, input)

    return c.json(successResponse({ material }, 'Material updated successfully'))
  })

  routes.post('/:id/purities', requireAuth, requireManage, async (c) => {
    const { id } = parseParams(c, materialIdParamSchema)
    const input = await parseJson(c, createMaterialPuritySchema)
    const purity = await materialService.createPurity(id, input)

    return c.json(successResponse({ purity }, 'Material purity created successfully'), 201)
  })

  routes.patch('/:id/purities/:purityId', requireAuth, requireManage, async (c) => {
    const { id, purityId } = parseParams(c, materialPurityParamsSchema)
    const input = await parseJson(c, updateMaterialPuritySchema)
    const purity = await materialService.updatePurity(id, purityId, input)

    return c.json(successResponse({ purity }, 'Material purity updated successfully'))
  })

  return routes
}
