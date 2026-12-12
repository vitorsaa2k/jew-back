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
import { createMetalRateSyncService } from '../modules/pricing/metal-rate-sync.service.ts'
import { createPricingRuleService } from '../modules/pricing/rule.service.ts'
import { createPricingService } from '../modules/pricing/pricing.service.ts'
import { createProductService } from '../modules/catalog/product.service.ts'
import { createCustomerService } from '../modules/customers/customer.service.ts'
import { createCustomRequestService } from '../modules/custom-requests/custom-request.service.ts'
import { createQuotationService } from '../modules/quotations/quotation.service.ts'
import { createOrderService } from '../modules/orders/order.service.ts'
import { createPaymentService } from '../modules/payments/payment.service.ts'
import { createProductionTaskService } from '../modules/production/production-task.service.ts'
import { createNotificationService } from '../modules/notifications/notification.service.ts'
import { createNotificationDeliveryService } from '../modules/notifications/notification-delivery.service.ts'
import { noopNotificationDeliveryQueue } from '../modules/notifications/notification-delivery.queue.ts'
import { createReadinessService } from '../modules/health/readiness.service.ts'
import { createMockEmailProvider } from '../integrations/email/mock-email.provider.ts'
import { createDisabledWhatsAppProvider } from '../integrations/messaging/disabled-whatsapp.provider.ts'
import { createMockMetalPriceProvider } from '../integrations/metal-prices/mock-metal-price.provider.ts'
import { createMockPaymentProvider } from '../integrations/payments/mock-payment.provider.ts'
import {
  InMemoryCategoryRepository,
  InMemoryMaterialRepository,
  InMemoryMetalRateRepository,
  InMemoryPricingRuleRepository,
  InMemoryProductRepository,
} from './catalog-fakes.ts'
import { InMemorySessionRepository, InMemoryUserRepository } from './fake-repositories.ts'
import {
  InMemoryCustomerRepository,
  InMemoryCustomRequestRepository,
  InMemoryQuotationRepository,
  InMemoryStorageAdapter,
} from './phase4-fakes.ts'
import {
  InMemoryOrderRepository,
  InMemoryPaymentRepository,
} from './phase5-fakes.ts'
import { InMemoryProductionTaskRepository } from './phase6-fakes.ts'
import { InMemoryNotificationRepository } from './phase7-fakes.ts'

export const TEST_SESSION_SECRET = 'test-session-secret-with-at-least-32-characters'
export const TEST_PAYMENT_WEBHOOK_SECRET = 'test-payment-webhook-secret-123456'

export function createTestContext() {
  const users = new InMemoryUserRepository()
  const sessions = new InMemorySessionRepository()
  const materials = new InMemoryMaterialRepository()
  const categories = new InMemoryCategoryRepository()
  const rates = new InMemoryMetalRateRepository(materials)
  const rules = new InMemoryPricingRuleRepository()
  const products = new InMemoryProductRepository(materials, categories)
  const customers = new InMemoryCustomerRepository()
  const customRequests = new InMemoryCustomRequestRepository(customers, materials)
  const quotations = new InMemoryQuotationRepository(customers, customRequests, materials)
  const orders = new InMemoryOrderRepository(customers)
  const payments = new InMemoryPaymentRepository()
  orders.bindPayments(payments)
  payments.bindOrders(orders)
  const productionTasks = new InMemoryProductionTaskRepository(orders, users)
  const notifications = new InMemoryNotificationRepository()
  const storage = new InMemoryStorageAdapter()
  const emailProvider = createMockEmailProvider({
    from: 'no-reply@example.com',
    logger: { info() {} },
  })
  const whatsappProvider = createDisabledWhatsAppProvider()
  const notificationDeliveryService = createNotificationDeliveryService({
    notifications,
    emailProvider,
    whatsappProvider,
    queue: noopNotificationDeliveryQueue,
  })
  const notificationService = createNotificationService({
    notifications,
    customers,
    users,
    emailProvider,
    whatsappProvider,
    deliveryQueue: noopNotificationDeliveryQueue,
  })
  const sessionService = createSessionService({
    sessions,
    users,
    ttlMs: 60_000,
    secret: TEST_SESSION_SECRET,
  })
  const customerService = createCustomerService({ customers, users })
  const authService = createAuthService({
    users,
    sessions: sessionService,
    customers: customerService,
  })
  const usersService = createUsersService({ users, sessions: sessionService })
  const materialService = createMaterialService({ materials })
  const categoryService = createCategoryService({ categories })
  const rateService = createMetalRateService({ rates, materials })
  const metalRateSyncService = createMetalRateSyncService({
    materials,
    rates,
    provider: createMockMetalPriceProvider(),
    logger: { error() {} },
  })
  const ruleService = createPricingRuleService({ rules })
  const pricingService = createPricingService({ rates, rules })
  const productService = createProductService({
    products,
    categories,
    materials,
    rules,
    pricing: pricingService,
  })
  const customRequestService = createCustomRequestService({
    customRequests,
    customerService,
    materials,
    storage,
  })
  const quotationService = createQuotationService({
    quotations,
    customRequests,
    customers,
    customerService,
    materials,
    notificationPublisher: notificationService,
  })
  const productionTaskService = createProductionTaskService({
    tasks: productionTasks,
    orders,
    users,
    storage,
    notificationPublisher: notificationService,
  })
  const paymentService = createPaymentService({
    payments,
    orders,
    provider: createMockPaymentProvider({ secret: TEST_PAYMENT_WEBHOOK_SECRET }),
    production: productionTaskService,
    notificationPublisher: notificationService,
  })
  const orderService = createOrderService({
    orders,
    customerService,
    products,
    quotations,
    pricing: pricingService,
    paymentService,
    production: productionTaskService,
    notificationPublisher: notificationService,
  })
  const readinessService = createReadinessService({
    databasePing: async () => {},
  })
  const app = createApp({
    authService,
    usersService,
    sessionService,
    materialService,
    categoryService,
    rateService,
    metalRateSyncService,
    ruleService,
    pricingService,
    productService,
    productRepository: products,
    customerService,
    customRequestService,
    quotationService,
    orderService,
    paymentService,
    productionTaskService,
    notificationService,
    notificationDeliveryService,
    readinessService,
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
    customers,
    customRequests,
    quotations,
    orders,
    payments,
    productionTasks,
    notifications,
    storage,
    sessionService,
    authService,
    usersService,
    materialService,
    categoryService,
    rateService,
    metalRateSyncService,
    ruleService,
    pricingService,
    productService,
    customerService,
    customRequestService,
    quotationService,
    orderService,
    paymentService,
    productionTaskService,
    notificationService,
    notificationDeliveryService,
    readinessService,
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
