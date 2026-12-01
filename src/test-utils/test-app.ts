import { env } from '../config/env.ts'
import type { Role } from '../generated/prisma/enums.ts'
import { createApp } from '../app.ts'
import { createAuthService } from '../modules/auth/auth.service.ts'
import { hashPassword } from '../modules/auth/password.ts'
import { createSessionService } from '../modules/auth/session.service.ts'
import type { SessionService } from '../modules/auth/session.service.ts'
import { createUsersService } from '../modules/users/users.service.ts'
import { createMaterialService } from '../modules/materials/material.service.ts'
import { createCategoryService } from '../modules/categories/category.service.ts'
import { createMetalRateService } from '../modules/pricing/rate.service.ts'
import { createPricingRuleService } from '../modules/pricing/rule.service.ts'
import { createPricingService } from '../modules/pricing/pricing.service.ts'
import { createProductService } from '../modules/catalog/product.service.ts'
import {
  InMemoryCategoryRepository,
  InMemoryMaterialRepository,
  InMemoryMetalRateRepository,
  InMemoryPricingRuleRepository,
  InMemoryProductRepository,
} from './catalog-fakes.ts'
import { InMemorySessionRepository, InMemoryUserRepository } from './fake-repositories.ts'

export const TEST_SESSION_SECRET = 'test-session-secret-with-at-least-32-characters'

export function createTestContext() {
  const users = new InMemoryUserRepository()
  const sessions = new InMemorySessionRepository()
  const materials = new InMemoryMaterialRepository()
  const categories = new InMemoryCategoryRepository()
  const rates = new InMemoryMetalRateRepository(materials)
  const rules = new InMemoryPricingRuleRepository()
  const products = new InMemoryProductRepository(materials, categories)
  const sessionService = createSessionService({
    sessions,
    users,
    ttlMs: 60_000,
    secret: TEST_SESSION_SECRET,
  })
  const authService = createAuthService({ users, sessions: sessionService })
  const usersService = createUsersService({ users, sessions: sessionService })
  const materialService = createMaterialService({ materials })
  const categoryService = createCategoryService({ categories })
  const rateService = createMetalRateService({ rates, materials })
  const ruleService = createPricingRuleService({ rules })
  const pricingService = createPricingService({ rates, rules })
  const productService = createProductService({
    products,
    categories,
    materials,
    rules,
    pricing: pricingService,
  })
  const app = createApp({
    authService,
    usersService,
    sessionService,
    materialService,
    categoryService,
    rateService,
    ruleService,
    pricingService,
    productService,
    productRepository: products,
  })

  return {
    app,
    users,
    sessions,
    materials,
    categories,
    rates,
    rules,
    products,
    sessionService,
    authService,
    usersService,
    materialService,
    categoryService,
    rateService,
    ruleService,
    pricingService,
    productService,
  }
}

export interface SeedUserInput {
  name?: string
  email: string
  password?: string
  role: Role
  isActive?: boolean
}

export async function seedUser(users: InMemoryUserRepository, input: SeedUserInput) {
  const passwordHash = await hashPassword(input.password ?? 'Password123')

  return users.create({
    name: input.name ?? 'Test User',
    email: input.email.toLowerCase(),
    passwordHash,
    role: input.role,
    isActive: input.isActive,
  })
}

export async function seedAuthenticatedUser(
  users: InMemoryUserRepository,
  sessionService: SessionService,
  input: SeedUserInput,
) {
  const user = await seedUser(users, input)
  const session = await sessionService.create(user.id)

  return {
    user,
    cookie: sessionCookieHeader(session.token),
  }
}

export function sessionCookieHeader(token: string): string {
  return `${env.SESSION_COOKIE_NAME}=${token}`
}

export function getSessionCookie(response: Response): string | undefined {
  const prefix = `${env.SESSION_COOKIE_NAME}=`
  const header = response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith(prefix))

  if (!header) {
    return undefined
  }

  return header.slice(prefix.length).split(';')[0]
}

export function getSessionSetCookie(response: Response): string | undefined {
  const prefix = `${env.SESSION_COOKIE_NAME}=`
  return response.headers.getSetCookie().find((cookie) => cookie.startsWith(prefix))
}
