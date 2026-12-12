import { Hono } from 'hono'
import { env } from '../../config/env.ts'
import { successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { createRequireAuth, createRequirePermission } from '../../shared/middleware/auth.ts'
import { createRateLimiter } from '../../shared/middleware/rate-limit.ts'
import { PERMISSIONS } from '../../shared/auth/permissions.ts'
import { parseJson, parseParams } from '../../shared/validation/validate.ts'
import type { SessionService } from '../auth/session.service.ts'
import type { PaymentService } from './payment.service.ts'
import { confirmManualPaymentSchema, paymentIdParamSchema } from './payment.schemas.ts'

export interface PaymentRouteDeps {
  paymentService: PaymentService
  sessionService: SessionService
}

export function createPaymentWebhookRoutes({ paymentService }: Pick<PaymentRouteDeps, 'paymentService'>) {
  const routes = new Hono<AppEnv>()
  const webhookRateLimit = createRateLimiter({
    scope: 'payment-webhook',
    max: env.WEBHOOK_RATE_LIMIT_MAX,
    windowMs: env.WEBHOOK_RATE_LIMIT_WINDOW_SECONDS * 1_000,
    trustProxy: env.TRUST_PROXY,
    enabled: env.RATE_LIMIT_ENABLED && env.NODE_ENV !== 'test',
  })

  routes.post('/webhook', webhookRateLimit, async (c) => {
    const rawBody = await c.req.text()
    const headers: Record<string, string | undefined> = {}

    c.req.raw.headers.forEach((value, key) => {
      headers[key] = value
    })

    const result = await paymentService.handleWebhook(rawBody, headers)

    return c.json(successResponse({ result }, 'Payment webhook processed successfully'))
  })

  return routes
}

export function createPaymentDashboardRoutes({
  paymentService,
  sessionService,
}: PaymentRouteDeps) {
  const routes = new Hono<AppEnv>()

  routes.use('*', createRequireAuth(sessionService))
  routes.use('*', createRequirePermission(PERMISSIONS.ORDERS_MANAGE))

  routes.post('/:id/confirm', async (c) => {
    const { id } = parseParams(c, paymentIdParamSchema)
    const input = await parseJson(c, confirmManualPaymentSchema)
    const result = await paymentService.confirmManual(c.get('user'), id, input)

    return c.json(successResponse(result, 'Payment confirmed successfully'))
  })

  return routes
}
