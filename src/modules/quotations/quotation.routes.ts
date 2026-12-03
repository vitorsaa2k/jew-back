import { Hono } from 'hono'
import { successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { createRequireAuth, createRequirePermission } from '../../shared/middleware/auth.ts'
import { PERMISSIONS } from '../../shared/auth/permissions.ts'
import { parseJson, parseParams, parseQuery } from '../../shared/validation/validate.ts'
import type { SessionService } from '../auth/session.service.ts'
import type { QuotationService } from './quotation.service.ts'
import {
  createQuotationSchema,
  quotationIdParamSchema,
  quotationListQuerySchema,
  updateQuotationSchema,
} from './quotation.schemas.ts'

export interface QuotationRouteDeps {
  quotationService: QuotationService
  sessionService: SessionService
}

export function createQuotationRoutes({
  quotationService,
  sessionService,
}: QuotationRouteDeps) {
  const routes = new Hono<AppEnv>()
  const requireAuth = createRequireAuth(sessionService)
  const requireManager = createRequirePermission(PERMISSIONS.QUOTATIONS_MANAGE)
  const requireCustomer = createRequirePermission(PERMISSIONS.QUOTATIONS_READ_OWN)

  routes.post('/', requireAuth, requireManager, async (c) => {
    const input = await parseJson(c, createQuotationSchema)
    const quotation = await quotationService.create(c.get('user'), input)

    return c.json(successResponse({ quotation }, 'Quotation created successfully'), 201)
  })

  routes.get('/', requireAuth, async (c) => {
    const query = parseQuery(c, quotationListQuerySchema)
    const result = await quotationService.list(c.get('user'), query)

    return c.json(successResponse(result, 'Quotations retrieved successfully'))
  })

  routes.post('/:id/send', requireAuth, requireManager, async (c) => {
    const { id } = parseParams(c, quotationIdParamSchema)
    const quotation = await quotationService.send(c.get('user'), id)

    return c.json(successResponse({ quotation }, 'Quotation sent successfully'))
  })

  routes.post('/:id/accept', requireAuth, requireCustomer, async (c) => {
    const { id } = parseParams(c, quotationIdParamSchema)
    const quotation = await quotationService.accept(c.get('user'), id)

    return c.json(successResponse({ quotation }, 'Quotation accepted successfully'))
  })

  routes.post('/:id/reject', requireAuth, requireCustomer, async (c) => {
    const { id } = parseParams(c, quotationIdParamSchema)
    const quotation = await quotationService.reject(c.get('user'), id)

    return c.json(successResponse({ quotation }, 'Quotation rejected successfully'))
  })

  routes.get('/:id', requireAuth, async (c) => {
    const { id } = parseParams(c, quotationIdParamSchema)
    const quotation = await quotationService.getById(c.get('user'), id)

    return c.json(successResponse({ quotation }, 'Quotation retrieved successfully'))
  })

  routes.patch('/:id', requireAuth, requireManager, async (c) => {
    const { id } = parseParams(c, quotationIdParamSchema)
    const input = await parseJson(c, updateQuotationSchema)
    const quotation = await quotationService.update(c.get('user'), id, input)

    return c.json(successResponse({ quotation }, 'Quotation updated successfully'))
  })

  return routes
}
