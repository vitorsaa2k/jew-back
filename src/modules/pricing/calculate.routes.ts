import { Hono } from 'hono'
import { successResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { createOptionalAuth } from '../../shared/middleware/auth.ts'
import { hasPermission, PERMISSIONS } from '../../shared/auth/permissions.ts'
import { NotFoundError } from '../../shared/errors/app-error.ts'
import { parseJson } from '../../shared/validation/validate.ts'
import type { SessionService } from '../auth/session.service.ts'
import type { ProductRepository } from '../catalog/product.repository.ts'
import { calculatePriceSchema } from './calculate.schemas.ts'
import { toAdminCalculationDto, toPublicCalculationDto } from './pricing.dto.ts'
import type { PricingService } from './pricing.service.ts'

export interface CalculateRouteDeps {
  productRepository: ProductRepository
  pricingService: PricingService
  sessionService: SessionService
}

export function createCalculateRoutes({
  productRepository,
  pricingService,
  sessionService,
}: CalculateRouteDeps) {
  const routes = new Hono<AppEnv>()
  const optionalAuth = createOptionalAuth(sessionService)

  routes.post('/calculate', optionalAuth, async (c) => {
    const input = await parseJson(c, calculatePriceSchema)
    const user = c.get('optionalUser')
    const canManage = Boolean(
      user &&
        (hasPermission(user.role, PERMISSIONS.PRICING_MANAGE) ||
          hasPermission(user.role, PERMISSIONS.PRODUCTS_MANAGE)),
    )

    const product = await productRepository.findByVariantId(input.productVariantId)
    const variant = product?.variants.find((candidate) => candidate.id === input.productVariantId)

    if (!product || !variant) {
      throw new NotFoundError('Product variant not found')
    }

    if (!canManage && (!product.isPublished || product.isArchived || !variant.isActive)) {
      throw new NotFoundError('Product variant not found')
    }

    const result = await pricingService.calculateVariant({
      variant,
      product,
      quantity: input.quantity,
      includeInternal: canManage,
    })

    const dto = canManage
      ? toAdminCalculationDto({
          productId: product.id,
          variantId: variant.id,
          quantity: input.quantity,
          result,
        })
      : toPublicCalculationDto({
          productId: product.id,
          variantId: variant.id,
          quantity: input.quantity,
          result,
        })

    return c.json(successResponse({ calculation: dto }, 'Price calculated successfully'))
  })

  return routes
}
