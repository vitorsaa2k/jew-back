import { Hono } from 'hono'
import { successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { createRequireAuth, createRequirePermission } from '../../shared/middleware/auth.ts'
import { PERMISSIONS } from '../../shared/auth/permissions.ts'
import { parseJson, parseParams, parseQuery } from '../../shared/validation/validate.ts'
import type { SessionService } from '../auth/session.service.ts'
import type { OrderService } from './order.service.ts'
import {
  createOrderSchema,
  orderFromQuotationSchema,
  orderIdParamSchema,
  orderListQuerySchema,
  updateOrderStatusSchema,
} from './order.schemas.ts'

export interface OrderRouteDeps {
  orderService: OrderService
  sessionService: SessionService
}

export function createOrderRoutes({ orderService, sessionService }: OrderRouteDeps) {
  const routes = new Hono<AppEnv>()
  const requireAuth = createRequireAuth(sessionService)
  const requireCreate = createRequirePermission(PERMISSIONS.ORDERS_CREATE_OWN)

  routes.post('/', requireAuth, requireCreate, async (c) => {
    const input = await parseJson(c, createOrderSchema)
    const order = await orderService.create(c.get('user'), input)

    return c.json(successResponse({ order }, 'Order created successfully'), 201)
  })

  routes.post('/from-quotation', requireAuth, async (c) => {
    const input = await parseJson(c, orderFromQuotationSchema)
    const order = await orderService.createFromQuotation(c.get('user'), input)

    return c.json(successResponse({ order }, 'Order created successfully'), 201)
  })

  routes.get('/', requireAuth, async (c) => {
    const query = parseQuery(c, orderListQuerySchema)
    const result = await orderService.list(c.get('user'), query)

    return c.json(successResponse(result, 'Orders retrieved successfully'))
  })

  routes.get('/:id', requireAuth, async (c) => {
    const { id } = parseParams(c, orderIdParamSchema)
    const order = await orderService.getById(c.get('user'), id)

    return c.json(successResponse({ order }, 'Order retrieved successfully'))
  })

  return routes
}

export function createOrderDashboardRoutes({ orderService, sessionService }: OrderRouteDeps) {
  const routes = new Hono<AppEnv>()

  routes.use('*', createRequireAuth(sessionService))
  routes.use('*', createRequirePermission(PERMISSIONS.ORDERS_MANAGE))

  routes.get('/', async (c) => {
    const query = parseQuery(c, orderListQuerySchema)
    const result = await orderService.listDashboard(query)

    return c.json(successResponse(result, 'Orders retrieved successfully'))
  })

  routes.get('/:id', async (c) => {
    const { id } = parseParams(c, orderIdParamSchema)
    const order = await orderService.getDashboardById(id)

    return c.json(successResponse({ order }, 'Order retrieved successfully'))
  })

  routes.patch('/:id/status', async (c) => {
    const { id } = parseParams(c, orderIdParamSchema)
    const input = await parseJson(c, updateOrderStatusSchema)
    const order = await orderService.updateStatus(c.get('user'), id, input)

    return c.json(successResponse({ order }, 'Order status updated successfully'))
  })

  return routes
}
