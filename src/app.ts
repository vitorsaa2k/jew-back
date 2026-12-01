import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { secureHeaders } from 'hono/secure-headers'
import { env } from './config/env.ts'
import { healthRoutes } from './modules/health/health.routes.ts'
import { createAuthRoutes } from './modules/auth/auth.routes.ts'
import { createEmployeeRoutes } from './modules/users/users.routes.ts'
import { createMaterialRoutes } from './modules/materials/material.routes.ts'
import { createCategoryRoutes } from './modules/categories/category.routes.ts'
import { createProductRoutes } from './modules/catalog/product.routes.ts'
import { createPricingRoutes } from './modules/pricing/pricing.routes.ts'
import { createAppDependencies } from './container.ts'
import type { AppDependencies } from './container.ts'
import { errorHandler } from './shared/errors/error-handler.ts'
import { notFoundHandler } from './shared/errors/not-found-handler.ts'
import type { AppEnv } from './shared/types/hono.ts'

export function createApp(dependencies: AppDependencies = createAppDependencies()) {
  const app = new Hono<AppEnv>()

  if (env.NODE_ENV !== 'test') {
    app.use('*', logger())
  }

  app.use('*', secureHeaders())
  app.use(
    '*',
    cors({
      origin: env.FRONTEND_URL,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
      maxAge: 86400,
    }),
  )

  const api = new Hono<AppEnv>()
  api.route('/health', healthRoutes)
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
      ruleService: dependencies.ruleService,
      pricingService: dependencies.pricingService,
      productRepository: dependencies.productRepository,
      sessionService: dependencies.sessionService,
    }),
  )

  app.route('/api/v1', api)

  app.notFound(notFoundHandler)
  app.onError(errorHandler)

  return app
}

export type App = ReturnType<typeof createApp>
