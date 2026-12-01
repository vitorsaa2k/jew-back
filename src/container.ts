import { prisma } from './shared/database/prisma.ts'
import { createUserRepository } from './modules/users/user.repository.prisma.ts'
import { createSessionRepository } from './modules/auth/session.repository.ts'
import { createSessionService } from './modules/auth/session.service.ts'
import type { SessionService } from './modules/auth/session.service.ts'
import { createAuthService } from './modules/auth/auth.service.ts'
import type { AuthService } from './modules/auth/auth.service.ts'
import { createUsersService } from './modules/users/users.service.ts'
import type { UsersService } from './modules/users/users.service.ts'
import { createMaterialRepository } from './modules/materials/material.repository.prisma.ts'
import { createMaterialService } from './modules/materials/material.service.ts'
import type { MaterialService } from './modules/materials/material.service.ts'
import { createCategoryRepository } from './modules/categories/category.repository.prisma.ts'
import { createCategoryService } from './modules/categories/category.service.ts'
import type { CategoryService } from './modules/categories/category.service.ts'
import { createMetalRateRepository } from './modules/pricing/rate.repository.prisma.ts'
import { createMetalRateService } from './modules/pricing/rate.service.ts'
import type { MetalRateService } from './modules/pricing/rate.service.ts'
import { createPricingRuleRepository } from './modules/pricing/rule.repository.prisma.ts'
import { createPricingRuleService } from './modules/pricing/rule.service.ts'
import type { PricingRuleService } from './modules/pricing/rule.service.ts'
import { createPricingService } from './modules/pricing/pricing.service.ts'
import type { PricingService } from './modules/pricing/pricing.service.ts'
import { createProductRepository } from './modules/catalog/product.repository.prisma.ts'
import type { ProductRepository } from './modules/catalog/product.repository.ts'
import { createProductService } from './modules/catalog/product.service.ts'
import type { ProductService } from './modules/catalog/product.service.ts'

export interface AppDependencies {
  authService: AuthService
  usersService: UsersService
  sessionService: SessionService
  materialService: MaterialService
  categoryService: CategoryService
  rateService: MetalRateService
  ruleService: PricingRuleService
  pricingService: PricingService
  productService: ProductService
  productRepository: ProductRepository
}

export function createAppDependencies(): AppDependencies {
  const users = createUserRepository(prisma)
  const sessions = createSessionRepository(prisma)
  const sessionService = createSessionService({ sessions, users })
  const materials = createMaterialRepository(prisma)
  const categories = createCategoryRepository(prisma)
  const rates = createMetalRateRepository(prisma)
  const rules = createPricingRuleRepository(prisma)
  const products = createProductRepository(prisma)
  const pricingService = createPricingService({ rates, rules })

  return {
    sessionService,
    authService: createAuthService({ users, sessions: sessionService }),
    usersService: createUsersService({ users, sessions: sessionService }),
    materialService: createMaterialService({ materials }),
    categoryService: createCategoryService({ categories }),
    rateService: createMetalRateService({ rates, materials }),
    ruleService: createPricingRuleService({ rules }),
    pricingService,
    productService: createProductService({
      products,
      categories,
      materials,
      rules,
      pricing: pricingService,
    }),
    productRepository: products,
  }
}
