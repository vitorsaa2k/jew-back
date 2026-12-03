import { Hono } from 'hono'
import { successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import {
  createRequireAuth,
  createRequirePermission,
  createRequireRole,
} from '../../shared/middleware/auth.ts'
import { PERMISSIONS } from '../../shared/auth/permissions.ts'
import { parseJson, parseParams, parseQuery } from '../../shared/validation/validate.ts'
import type { SessionService } from '../auth/session.service.ts'
import type { CustomerService } from './customer.service.ts'
import {
  createCustomerSchema,
  customerIdParamSchema,
  customerListQuerySchema,
  updateCustomerSchema,
  updateSelfCustomerSchema,
} from './customer.schemas.ts'

export interface CustomerRouteDeps {
  customerService: CustomerService
  sessionService: SessionService
}

export function createCustomerRoutes({ customerService, sessionService }: CustomerRouteDeps) {
  const routes = new Hono<AppEnv>()

  routes.use('*', createRequireAuth(sessionService))
  routes.use('*', createRequireRole('CUSTOMER'))

  routes.get('/me', async (c) => {
    const customer = await customerService.getSelf(c.get('user'))

    return c.json(successResponse({ customer }, 'Customer profile retrieved successfully'))
  })

  routes.patch('/me', async (c) => {
    const input = await parseJson(c, updateSelfCustomerSchema)
    const customer = await customerService.updateSelf(c.get('user'), input)

    return c.json(successResponse({ customer }, 'Customer profile updated successfully'))
  })

  return routes
}

export function createCustomerDashboardRoutes({
  customerService,
  sessionService,
}: CustomerRouteDeps) {
  const routes = new Hono<AppEnv>()

  routes.use('*', createRequireAuth(sessionService))
  routes.use('*', createRequirePermission(PERMISSIONS.CUSTOMERS_MANAGE))

  routes.get('/', async (c) => {
    const query = parseQuery(c, customerListQuerySchema)
    const result = await customerService.list(query)

    return c.json(successResponse(result, 'Customers retrieved successfully'))
  })

  routes.get('/:id', async (c) => {
    const { id } = parseParams(c, customerIdParamSchema)
    const customer = await customerService.getById(id)

    return c.json(successResponse({ customer }, 'Customer retrieved successfully'))
  })

  routes.post('/', async (c) => {
    const input = await parseJson(c, createCustomerSchema)
    const customer = await customerService.create(input)

    return c.json(successResponse({ customer }, 'Customer created successfully'), 201)
  })

  routes.patch('/:id', async (c) => {
    const { id } = parseParams(c, customerIdParamSchema)
    const input = await parseJson(c, updateCustomerSchema)
    const customer = await customerService.update(id, input)

    return c.json(successResponse({ customer }, 'Customer updated successfully'))
  })

  return routes
}
