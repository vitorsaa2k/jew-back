import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { env } from '../../config/env.ts'
import { prisma, disconnectDatabase } from '../../shared/database/prisma.ts'
import { hashPassword } from '../auth/password.ts'
import { createCustomerRepository } from '../customers/customer.repository.prisma.ts'
import { createUserRepository } from '../users/user.repository.prisma.ts'
import { createNotificationRepository } from './notification.repository.prisma.ts'
import { createNotificationService } from './notification.service.ts'
import { createNotificationDeliveryService } from './notification-delivery.service.ts'
import { createMockEmailProvider } from '../../integrations/email/mock-email.provider.ts'
import { createDisabledWhatsAppProvider } from '../../integrations/messaging/disabled-whatsapp.provider.ts'
import {
  createJobRuntime,
  createNotificationDeliveryQueue,
} from '../../jobs/jobs.runtime.ts'
import type { JobRuntime } from '../../jobs/jobs.runtime.ts'
import type { NotificationDeliveryQueueHandle } from '../../jobs/jobs.runtime.ts'
import type { NotificationService } from './notification.service.ts'

const TEST_EMAIL = 'phase7-integration@example.com'

let user: {
  id: string
  name: string
  email: string
  role: 'CUSTOMER'
  isActive: boolean
}
let customerId = ''
let deliveryQueue: NotificationDeliveryQueueHandle
let jobRuntime: JobRuntime
let notificationService: NotificationService

async function cleanup() {
  await prisma.notification.deleteMany({
    where: { recipientEmail: TEST_EMAIL },
  })
  await prisma.customer.deleteMany({ where: { email: TEST_EMAIL } })
  await prisma.user.deleteMany({ where: { email: TEST_EMAIL } })
}

async function waitForDeliveryStatus(
  notificationId: string,
  status: 'SENT' | 'FAILED' | 'SKIPPED',
) {
  const deadline = Date.now() + 10_000

  while (Date.now() < deadline) {
    const delivery = await prisma.notificationDelivery.findFirst({
      where: { notificationId, channel: 'EMAIL' },
    })

    if (delivery?.status === status) {
      return delivery
    }

    await new Promise((resolve) => setTimeout(resolve, 100))
  }

  throw new Error(`Delivery for notification ${notificationId} did not reach ${status}`)
}

beforeAll(async () => {
  await cleanup()

  const created = await prisma.user.create({
    data: {
      name: 'Phase 7 Customer',
      email: TEST_EMAIL,
      passwordHash: await hashPassword('Password123'),
      role: 'CUSTOMER',
    },
  })
  user = {
    id: created.id,
    name: created.name,
    email: created.email,
    role: 'CUSTOMER',
    isActive: created.isActive,
  }
  const customer = await prisma.customer.create({
    data: {
      userId: created.id,
      name: 'Phase 7 Customer',
      email: TEST_EMAIL,
      phone: '+5511999999999',
    },
  })
  customerId = customer.id

  const notifications = createNotificationRepository(prisma)
  const emailProvider = createMockEmailProvider({
    from: env.EMAIL_FROM,
    logger: { info() {} },
  })
  const whatsappProvider = createDisabledWhatsAppProvider()
  deliveryQueue = createNotificationDeliveryQueue(env)
  const notificationDeliveryService = createNotificationDeliveryService({
    notifications,
    emailProvider,
    whatsappProvider,
    queue: deliveryQueue,
    logger: { warn() {} },
  })
  const notificationServiceInstance = createNotificationService({
    notifications,
    customers: createCustomerRepository(prisma),
    users: createUserRepository(prisma),
    emailProvider,
    whatsappProvider,
    deliveryQueue,
    logger: { warn() {} },
  })
  jobRuntime = createJobRuntime({
    env,
    deliveryQueue,
    notificationDeliveryService,
    quotationService: {
      async expireOverdue() {
        return { expired: 0 }
      },
    },
    metalRateSyncService: {
      async sync() {
        return {
          provider: 'test',
          configured: false,
          currency: env.DEFAULT_CURRENCY,
          requestedMaterials: 0,
          quotesReceived: 0,
          saved: 0,
          skippedDuplicates: 0,
          unmatchedQuotes: 0,
          invalidQuotes: 0,
        }
      },
    },
    logger: { info() {}, error() {} },
  })
  await jobRuntime.start()
  notificationService = notificationServiceInstance
})

afterAll(async () => {
  await jobRuntime?.stop()
  await cleanup()
  await disconnectDatabase()
})

describe('Phase 7 notifications integration', () => {
  it('persists notifications and delivers email through the BullMQ worker', async () => {
    await notificationService.publish({
      type: 'PAYMENT_CONFIRMED',
      orderId: 'integration-order-1',
      orderNumber: 'INT-1',
      customerId,
      amount: '125.00',
      currency: 'BRL',
    })

    const notification = await prisma.notification.findFirst({
      where: { dedupeKey: `payment-confirmed:integration-order-1:${user.id}` },
      include: { deliveries: true },
    })

    expect(notification).not.toBeNull()
    expect(notification?.userId).toBe(user.id)
    expect(notification?.deliveries).toHaveLength(1)

    const delivery = await waitForDeliveryStatus(notification!.id, 'SENT')

    expect(delivery.attempts).toBe(1)
    expect(delivery.providerMessageId).toMatch(/^mock_email_/)
    expect(delivery.sentAt).not.toBeNull()

    await notificationService.publish({
      type: 'PAYMENT_CONFIRMED',
      orderId: 'integration-order-1',
      orderNumber: 'INT-1',
      customerId,
      amount: '125.00',
      currency: 'BRL',
    })

    expect(
      await prisma.notification.count({
        where: { dedupeKey: `payment-confirmed:integration-order-1:${user.id}` },
      }),
    ).toBe(1)
  })

  it('respects updated preferences before enqueueing external deliveries', async () => {
    await notificationService.updatePreferences(user, {
      preferences: [{ type: 'ORDER_READY', emailEnabled: false }],
    })
    await notificationService.publish({
      type: 'ORDER_READY',
      orderId: 'integration-order-2',
      orderNumber: 'INT-2',
      customerId,
    })

    const notification = await prisma.notification.findFirst({
      where: { dedupeKey: `order-ready:integration-order-2:${user.id}` },
      include: { deliveries: true },
    })

    expect(notification).not.toBeNull()
    expect(notification?.deliveries).toHaveLength(0)
  })
})
