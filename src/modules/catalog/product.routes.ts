import { Hono } from 'hono'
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
import type { ProductService } from './product.service.ts'
import {
  createProductSchema,
  productDetailQuerySchema,
  productIdParamSchema,
  productListQuerySchema,
  updateProductSchema,
} from './product.schemas.ts'

export interface ProductRouteDeps {
  productService: ProductService
  sessionService: SessionService
}

export function createProductRoutes({ productService, sessionService }: ProductRouteDeps) {
  const routes = new Hono<AppEnv>()
  const optionalAuth = createOptionalAuth(sessionService)
  const requireAuth = createRequireAuth(sessionService)
  const requireManage = createRequirePermission(PERMISSIONS.PRODUCTS_MANAGE)

  routes.get('/', optionalAuth, async (c) => {
    const query = parseQuery(c, productListQuerySchema)
    const user = c.get('optionalUser')
    const canManage = Boolean(user && hasPermission(user.role, PERMISSIONS.PRODUCTS_MANAGE))

    if (!canManage && (query.includeUnpublished || query.includeArchived)) {
      throw new ForbiddenError('You do not have permission to view unpublished products')
    }

    const result = await productService.list(query, canManage)

    return c.json(successResponse(result, 'Products retrieved successfully'))
  })

  routes.get('/:id', optionalAuth, async (c) => {
    const { id } = parseParams(c, productIdParamSchema)
    const query = parseQuery(c, productDetailQuerySchema)
    const user = c.get('optionalUser')
    const canManage = Boolean(user && hasPermission(user.role, PERMISSIONS.PRODUCTS_MANAGE))

    if (!canManage && query.includeArchived) {
      throw new ForbiddenError('You do not have permission to view archived products')
    }

    const product = await productService.getById(id, query.includeArchived, canManage)

    return c.json(successResponse({ product }, 'Product retrieved successfully'))
  })

  routes.post('/', requireAuth, requireManage, async (c) => {
    const input = await parseJson(c, createProductSchema)
    const product = await productService.create(input)

    return c.json(successResponse({ product }, 'Product created successfully'), 201)
  })

  routes.patch('/:id', requireAuth, requireManage, async (c) => {
    const { id } = parseParams(c, productIdParamSchema)
    const input = await parseJson(c, updateProductSchema)
    const product = await productService.update(id, input)

    return c.json(successResponse({ product }, 'Product updated successfully'))
  })

  routes.delete('/:id', requireAuth, requireManage, async (c) => {
    const { id } = parseParams(c, productIdParamSchema)
    const product = await productService.delete(id)

    return c.json(successResponse({ product }, 'Product archived successfully'))
  })

  return routes
}
