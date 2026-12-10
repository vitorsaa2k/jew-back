import { Hono } from 'hono'
import type { AppEnv } from '../../shared/types/hono.ts'
import type { SessionService } from '../auth/session.service.ts'
import type { ProductRepository } from '../catalog/product.repository.ts'
import { createCalculateRoutes } from './calculate.routes.ts'
import type { PricingService } from './pricing.service.ts'
import type { MetalRateSyncService } from './metal-rate-sync.service.ts'
import type { MetalRateService } from './rate.service.ts'
import { createMetalRateRoutes } from './rate.routes.ts'
import type { PricingRuleService } from './rule.service.ts'
import { createPricingRuleRoutes } from './rule.routes.ts'

export interface PricingRouteDeps {
  rateService: MetalRateService
  metalRateSyncService: MetalRateSyncService
  ruleService: PricingRuleService
  pricingService: PricingService
  productRepository: ProductRepository
  sessionService: SessionService
}

export function createPricingRoutes({
  rateService,
  metalRateSyncService,
  ruleService,
  pricingService,
  productRepository,
  sessionService,
}: PricingRouteDeps) {
  const routes = new Hono<AppEnv>()

  routes.route(
    '/',
    createMetalRateRoutes({ rateService, metalRateSyncService, sessionService }),
  )
  routes.route('/', createPricingRuleRoutes({ ruleService, sessionService }))
  routes.route(
    '/',
    createCalculateRoutes({ productRepository, pricingService, sessionService }),
  )

  return routes
}
