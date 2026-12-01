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
import type { CategoryService } from './category.service.ts'
import {
  categoryIdParamSchema,
  categoryListQuerySchema,
  createCategorySchema,
  updateCategorySchema,
} from './category.schemas.ts'

export interface CategoryRouteDeps {
  categoryService: CategoryService
  sessionService: SessionService
}

export function createCategoryRoutes({ categoryService, sessionService }: CategoryRouteDeps) {
  const routes = new Hono<AppEnv>()
  const optionalAuth = createOptionalAuth(sessionService)
  const requireAuth = createRequireAuth(sessionService)
  const requireManage = createRequirePermission(PERMISSIONS.PRODUCTS_MANAGE)

  function assertCanViewInactive(c: Context<AppEnv>) {
    const user = c.get('optionalUser')

    if (!user || !hasPermission(user.role, PERMISSIONS.PRODUCTS_MANAGE)) {
      throw new ForbiddenError('You do not have permission to view inactive categories')
    }
  }

  routes.get('/', optionalAuth, async (c) => {
    const query = parseQuery(c, categoryListQuerySchema)

    if (query.includeInactive) {
      assertCanViewInactive(c)
    }

    const categories = await categoryService.list(query.includeInactive)

    return c.json(successResponse({ categories }, 'Categories retrieved successfully'))
  })

  routes.get('/:id', optionalAuth, async (c) => {
    const { id } = parseParams(c, categoryIdParamSchema)
    const query = parseQuery(c, categoryListQuerySchema)

    if (query.includeInactive) {
      assertCanViewInactive(c)
    }

    const category = await categoryService.getById(id, query.includeInactive)

    return c.json(successResponse({ category }, 'Category retrieved successfully'))
  })

  routes.post('/', requireAuth, requireManage, async (c) => {
    const input = await parseJson(c, createCategorySchema)
    const category = await categoryService.create(input)

    return c.json(successResponse({ category }, 'Category created successfully'), 201)
  })

  routes.patch('/:id', requireAuth, requireManage, async (c) => {
    const { id } = parseParams(c, categoryIdParamSchema)
    const input = await parseJson(c, updateCategorySchema)
    const category = await categoryService.update(id, input)

    return c.json(successResponse({ category }, 'Category updated successfully'))
  })

  routes.delete('/:id', requireAuth, requireManage, async (c) => {
    const { id } = parseParams(c, categoryIdParamSchema)
    await categoryService.delete(id)

    return c.json(successResponse(null, 'Category deleted successfully'))
  })

  return routes
}
