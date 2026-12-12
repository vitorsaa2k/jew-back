import { env } from './config/env.ts'
import { prisma } from './shared/database/prisma.ts'
import { createLocalStorageAdapter } from './shared/storage/local-storage.ts'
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
import { createMetalRateSyncService } from './modules/pricing/metal-rate-sync.service.ts'
import type { MetalRateSyncService } from './modules/pricing/metal-rate-sync.service.ts'
import { createPricingRuleRepository } from './modules/pricing/rule.repository.prisma.ts'
import { createPricingRuleService } from './modules/pricing/rule.service.ts'
import type { PricingRuleService } from './modules/pricing/rule.service.ts'
import { createPricingService } from './modules/pricing/pricing.service.ts'
import type { PricingService } from './modules/pricing/pricing.service.ts'
import { createProductRepository } from './modules/catalog/product.repository.prisma.ts'
import type { ProductRepository } from './modules/catalog/product.repository.ts'
import { createProductService } from './modules/catalog/product.service.ts'
import type { ProductService } from './modules/catalog/product.service.ts'
import { createCustomerRepository } from './modules/customers/customer.repository.prisma.ts'
import { createCustomerService } from './modules/customers/customer.service.ts'
import type { CustomerService } from './modules/customers/customer.service.ts'
import { createCustomRequestRepository } from './modules/custom-requests/custom-request.repository.prisma.ts'
import { createCustomRequestService } from './modules/custom-requests/custom-request.service.ts'
import type { CustomRequestService } from './modules/custom-requests/custom-request.service.ts'
import { createQuotationRepository } from './modules/quotations/quotation.repository.prisma.ts'
import { createQuotationService } from './modules/quotations/quotation.service.ts'
import type { QuotationService } from './modules/quotations/quotation.service.ts'
import { createOrderRepository } from './modules/orders/order.repository.prisma.ts'
import { createOrderService } from './modules/orders/order.service.ts'
import type { OrderService } from './modules/orders/order.service.ts'
import { createPaymentRepository } from './modules/payments/payment.repository.prisma.ts'
import { createPaymentService } from './modules/payments/payment.service.ts'
import type { PaymentService } from './modules/payments/payment.service.ts'
import { createProductionTaskRepository } from './modules/production/production-task.repository.prisma.ts'
import { createProductionTaskService } from './modules/production/production-task.service.ts'
import type { ProductionTaskService } from './modules/production/production-task.service.ts'
import { createNotificationRepository } from './modules/notifications/notification.repository.prisma.ts'
import { createNotificationService } from './modules/notifications/notification.service.ts'
import type { NotificationService } from './modules/notifications/notification.service.ts'
import { createNotificationDeliveryService } from './modules/notifications/notification-delivery.service.ts'
import type { NotificationDeliveryService } from './modules/notifications/notification-delivery.service.ts'
import { noopNotificationDeliveryQueue } from './modules/notifications/notification-delivery.queue.ts'
import type { NotificationDeliveryQueue } from './modules/notifications/notification-delivery.queue.ts'
import { createSafeNotificationPublisher } from './modules/notifications/notification-publisher.ts'
import { createPaymentProvider } from './integrations/payments/payment-provider.factory.ts'
import { createEmailProvider } from './integrations/email/email-provider.factory.ts'
import { createWhatsAppProvider } from './integrations/messaging/whatsapp-provider.factory.ts'
import { createMetalPriceProvider } from './integrations/metal-prices/metal-price-provider.factory.ts'
import { createReadinessService } from './modules/health/readiness.service.ts'
import type { ReadinessService } from './modules/health/readiness.service.ts'

export interface AppDependenciesOptions {
  notificationDeliveryQueue?: NotificationDeliveryQueue
  redisPing?: () => Promise<unknown>
}

export interface AppDependencies {
  authService: AuthService
  usersService: UsersService
  sessionService: SessionService
  materialService: MaterialService
  categoryService: CategoryService
  rateService: MetalRateService
  metalRateSyncService: MetalRateSyncService
  ruleService: PricingRuleService
  pricingService: PricingService
  productService: ProductService
  productRepository: ProductRepository
  customerService: CustomerService
  customRequestService: CustomRequestService
  quotationService: QuotationService
  orderService: OrderService
  paymentService: PaymentService
  productionTaskService: ProductionTaskService
  notificationService: NotificationService
  notificationDeliveryService: NotificationDeliveryService
  readinessService: ReadinessService
}

export function createAppDependencies(
  options: AppDependenciesOptions = {},
): AppDependencies {
  const notificationDeliveryQueue =
    options.notificationDeliveryQueue ?? noopNotificationDeliveryQueue
  const users = createUserRepository(prisma)
  const sessions = createSessionRepository(prisma)
  const sessionService = createSessionService({ sessions, users })
  const materials = createMaterialRepository(prisma)
  const categories = createCategoryRepository(prisma)
  const rates = createMetalRateRepository(prisma)
  const rules = createPricingRuleRepository(prisma)
  const products = createProductRepository(prisma)
  const customerRepository = createCustomerRepository(prisma)
  const customRequests = createCustomRequestRepository(prisma)
  const quotations = createQuotationRepository(prisma)
  const orders = createOrderRepository(prisma)
  const payments = createPaymentRepository(prisma)
  const productionTasks = createProductionTaskRepository(prisma)
  const notificationRepository = createNotificationRepository(prisma)
  const storage = createLocalStorageAdapter({ directory: env.STORAGE_LOCAL_DIR })
  const emailProvider = createEmailProvider(env)
  const whatsappProvider = createWhatsAppProvider(env)
  const notificationDeliveryService = createNotificationDeliveryService({
    notifications: notificationRepository,
    emailProvider,
    whatsappProvider,
    queue: notificationDeliveryQueue,
  })
  const notificationService = createNotificationService({
    notifications: notificationRepository,
    customers: customerRepository,
    users,
    emailProvider,
    whatsappProvider,
    deliveryQueue: notificationDeliveryQueue,
  })
  const notificationPublisher = createSafeNotificationPublisher(notificationService)
  const pricingService = createPricingService({ rates, rules })
  const customerService = createCustomerService({ customers: customerRepository, users })
  const productionTaskService = createProductionTaskService({
    tasks: productionTasks,
    orders,
    users,
    storage,
    notificationPublisher,
  })
  const paymentService = createPaymentService({
    payments,
    orders,
    provider: createPaymentProvider(env),
    production: productionTaskService,
    notificationPublisher,
  })
  const orderService = createOrderService({
    orders,
    customerService,
    products,
    quotations,
    pricing: pricingService,
    paymentService,
    production: productionTaskService,
    notificationPublisher,
  })
  const readinessService = createReadinessService({
    databasePing: () => prisma.$queryRaw`SELECT 1`,
    ...(options.redisPing ? { redisPing: options.redisPing } : {}),
  })

  return {
    sessionService,
    authService: createAuthService({
      users,
      sessions: sessionService,
      customers: customerService,
    }),
    usersService: createUsersService({ users, sessions: sessionService }),
    materialService: createMaterialService({ materials }),
    categoryService: createCategoryService({ categories }),
    rateService: createMetalRateService({ rates, materials }),
    metalRateSyncService: createMetalRateSyncService({
      materials,
      rates,
      provider: createMetalPriceProvider(env),
    }),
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
    customerService,
    customRequestService: createCustomRequestService({
      customRequests,
      customerService,
      materials,
      storage,
    }),
    quotationService: createQuotationService({
      quotations,
      customRequests,
      customers: customerRepository,
      customerService,
      materials,
      notificationPublisher,
    }),
    orderService,
    paymentService,
    productionTaskService,
    notificationService,
    notificationDeliveryService,
    readinessService,
  }
}
