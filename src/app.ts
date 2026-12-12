import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { env } from './config/env.ts'
import { createHealthRoutes } from './modules/health/health.routes.ts'
import { createRequestContext } from './shared/middleware/request-context.ts'
import { createOriginGuard } from './shared/middleware/origin-guard.ts'
import { createRequestBodyLimit } from './shared/middleware/request-body-limit.ts'
import { createAuthRoutes } from './modules/auth/auth.routes.ts'
import { createEmployeeRoutes } from './modules/users/users.routes.ts'
import { createMaterialRoutes } from './modules/materials/material.routes.ts'
import { createCategoryRoutes } from './modules/categories/category.routes.ts'
import { createProductRoutes } from './modules/catalog/product.routes.ts'
import { createPricingRoutes } from './modules/pricing/pricing.routes.ts'
import { createStoreRoutes } from './modules/store/store.routes.ts'
import {
  createCustomerDashboardRoutes,
  createCustomerRoutes,
} from './modules/customers/customer.routes.ts'
import { createCustomRequestRoutes } from './modules/custom-requests/custom-request.routes.ts'
import { createQuotationRoutes } from './modules/quotations/quotation.routes.ts'
import {
  createOrderDashboardRoutes,
  createOrderRoutes,
} from './modules/orders/order.routes.ts'
import {
  createPaymentDashboardRoutes,
  createPaymentWebhookRoutes,
} from './modules/payments/payment.routes.ts'
import {
  createEmployeeTaskRoutes,
  createProductionTaskRoutes,
} from './modules/production/production-task.routes.ts'
import { createNotificationRoutes } from './modules/notifications/notification.routes.ts'
import { createAppDependencies } from './container.ts'
import type { AppDependencies } from './container.ts'
import { errorHandler } from './shared/errors/error-handler.ts'
import { notFoundHandler } from './shared/errors/not-found-handler.ts'
import type { AppEnv } from './shared/types/hono.ts'

export function createApp(dependencies: AppDependencies = createAppDependencies()) {
  const app = new Hono<AppEnv>()

  app.use('*', createRequestContext({ nodeEnv: env.NODE_ENV }))
  app.use('*', secureHeaders())
  app.use(
    '*',
    cors({
      origin: env.FRONTEND_URL,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
      exposeHeaders: [
        'X-Request-Id',
        'Retry-After',
        'RateLimit-Limit',
        'RateLimit-Remaining',
        'RateLimit-Reset',
      ],
      credentials: true,
      maxAge: 86400,
    }),
  )
  app.use(
    '*',
    createOriginGuard({
      allowedOrigins: [env.FRONTEND_URL],
      exemptPaths: ['/api/v1/payments/webhook'],
    }),
  )
  app.use(
    '*',
    createRequestBodyLimit({ maxSize: env.REQUEST_BODY_LIMIT_BYTES }),
  )

  const api = new Hono<AppEnv>()
  api.route(
    '/health',
    createHealthRoutes({ readinessService: dependencies.readinessService }),
  )
  api.route(
    '/auth',
    createAuthRoutes({
      authService: dependencies.authService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/employees',
    createEmployeeRoutes({
      usersService: dependencies.usersService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/materials',
    createMaterialRoutes({
      materialService: dependencies.materialService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/categories',
    createCategoryRoutes({
      categoryService: dependencies.categoryService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/products',
    createProductRoutes({
      productService: dependencies.productService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/pricing',
    createPricingRoutes({
      rateService: dependencies.rateService,
      metalRateSyncService: dependencies.metalRateSyncService,
      ruleService: dependencies.ruleService,
      pricingService: dependencies.pricingService,
      productRepository: dependencies.productRepository,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/store',
    createStoreRoutes({
      productService: dependencies.productService,
      categoryService: dependencies.categoryService,
    }),
  )
  api.route(
    '/customers',
    createCustomerRoutes({
      customerService: dependencies.customerService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/dashboard/customers',
    createCustomerDashboardRoutes({
      customerService: dependencies.customerService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/custom-requests',
    createCustomRequestRoutes({
      customRequestService: dependencies.customRequestService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/quotations',
    createQuotationRoutes({
      quotationService: dependencies.quotationService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/orders',
    createOrderRoutes({
      orderService: dependencies.orderService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/dashboard/orders',
    createOrderDashboardRoutes({
      orderService: dependencies.orderService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/payments',
    createPaymentWebhookRoutes({
      paymentService: dependencies.paymentService,
    }),
  )
  api.route(
    '/dashboard/payments',
    createPaymentDashboardRoutes({
      paymentService: dependencies.paymentService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/production/tasks',
    createProductionTaskRoutes({
      productionTaskService: dependencies.productionTaskService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/employee/tasks',
    createEmployeeTaskRoutes({
      productionTaskService: dependencies.productionTaskService,
      sessionService: dependencies.sessionService,
    }),
  )
  api.route(
    '/notifications',
    createNotificationRoutes({
      notificationService: dependencies.notificationService,
      sessionService: dependencies.sessionService,
    }),
  )

  app.route('/api/v1', api)

  app.notFound(notFoundHandler)
  app.onError(errorHandler)

  return app
}

export type App = ReturnType<typeof createApp>
