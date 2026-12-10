import { describe, expect, it } from 'vitest'
import { createNotificationDeliveryService } from './notification-delivery.service.ts'
import type { NotificationDeliveryQueue } from './notification-delivery.queue.ts'
import type { EmailProvider } from '../../integrations/email/email-provider.ts'
import { createMockEmailProvider } from '../../integrations/email/mock-email.provider.ts'
import { createDisabledEmailProvider } from '../../integrations/email/disabled-email.provider.ts'
import { createDisabledWhatsAppProvider } from '../../integrations/messaging/disabled-whatsapp.provider.ts'
import {
  createTestContext,
} from '../../test-utils/test-app.ts'
import type { InMemoryNotificationRepository } from '../../test-utils/phase7-fakes.ts'

async function notificationFor(
  notifications: InMemoryNotificationRepository,
  overrides: { email?: string; phone?: string | null } = {},
) {
  return notifications.create({
    userId: null,
    type: 'NEW_ORDER',
    title: 'New order',
    message: 'New order placed.',
    data: { orderId: 'order-1' },
    dedupeKey: `key-${Math.random()}`,
    recipientName: 'Customer',
    recipientEmail: overrides.email ?? 'customer@example.com',
    recipientPhone: overrides.phone ?? null,
  })
}

function captureQueue() {
  const enqueued: string[] = []
  const queue: NotificationDeliveryQueue = {
    async enqueueDelivery(deliveryId) {
      enqueued.push(deliveryId)
    },
  }

  return { queue, enqueued }
}

describe('NotificationDeliveryService', () => {
  it('sends an email and marks the delivery as sent', async () => {
    const context = createTestContext()
    const notification = await notificationFor(context.notifications)
    const delivery = await context.notifications.createDelivery(
      notification.id,
      'EMAIL',
      'PENDING',
    )
    const { queue } = captureQueue()
    const sent: string[] = []
    const provider: EmailProvider = {
      name: 'test',
      isConfigured: true,
      async send(message) {
        sent.push(message.to)
        return { providerMessageId: 'provider-1' }
      },
    }
    const service = createNotificationDeliveryService({
      notifications: context.notifications,
      emailProvider: provider,
      whatsappProvider: createDisabledWhatsAppProvider(),
      queue,
      logger: { warn() {} },
    })

    await service.process(delivery.id)

    expect(sent).toEqual(['customer@example.com'])
    const updated = await context.notifications.findDeliveryById(delivery.id)
    expect(updated?.status).toBe('SENT')
    expect(updated?.attempts).toBe(1)
    expect(updated?.providerMessageId).toBe('provider-1')
    expect(updated?.sentAt).toBeInstanceOf(Date)
  })

  it('records a failed attempt and rethrows provider errors', async () => {
    const context = createTestContext()
    const notification = await notificationFor(context.notifications)
    const delivery = await context.notifications.createDelivery(
      notification.id,
      'EMAIL',
      'PENDING',
    )
    const { queue } = captureQueue()
    const provider: EmailProvider = {
      name: 'test',
      isConfigured: true,
      async send() {
        throw new Error('SMTP unavailable')
      },
    }
    const service = createNotificationDeliveryService({
      notifications: context.notifications,
      emailProvider: provider,
      whatsappProvider: createDisabledWhatsAppProvider(),
      queue,
      logger: { warn() {} },
    })

    await expect(service.process(delivery.id)).rejects.toThrow('SMTP unavailable')

    const updated = await context.notifications.findDeliveryById(delivery.id)
    expect(updated?.status).toBe('FAILED')
    expect(updated?.attempts).toBe(1)
    expect(updated?.lastError).toBe('SMTP unavailable')
  })

  it('skips deliveries when the provider is not configured', async () => {
    const context = createTestContext()
    const notification = await notificationFor(context.notifications)
    const delivery = await context.notifications.createDelivery(
      notification.id,
      'EMAIL',
      'PENDING',
    )
    const { queue } = captureQueue()
    const service = createNotificationDeliveryService({
      notifications: context.notifications,
      emailProvider: createDisabledEmailProvider(),
      whatsappProvider: createDisabledWhatsAppProvider(),
      queue,
      logger: { warn() {} },
    })

    await service.process(delivery.id)

    const updated = await context.notifications.findDeliveryById(delivery.id)
    expect(updated?.status).toBe('SKIPPED')
    expect(updated?.lastError).toBe('Email provider is not configured')
  })

  it('does not send a delivery again after it was sent', async () => {
    const context = createTestContext()
    const notification = await notificationFor(context.notifications)
    const delivery = await context.notifications.createDelivery(
      notification.id,
      'EMAIL',
      'PENDING',
    )
    const { queue } = captureQueue()
    let sends = 0
    const provider = createMockEmailProvider({
      from: 'no-reply@example.com',
      logger: { info() {} },
    })
    const service = createNotificationDeliveryService({
      notifications: context.notifications,
      emailProvider: {
        ...provider,
        async send(message) {
          sends += 1
          return provider.send(message)
        },
      },
      whatsappProvider: createDisabledWhatsAppProvider(),
      queue,
      logger: { warn() {} },
    })

    await context.notifications.updateDelivery(delivery.id, { status: 'SENT', attempts: 1 })
    await service.process(delivery.id)

    expect(sends).toBe(0)
  })

  it('sweeps only due deliveries below max attempts', async () => {
    const context = createTestContext()
    const old = new Date(Date.now() - 60 * 60 * 1000)
    const recent = new Date()
    const pending = await notificationFor(context.notifications)
    const failed = await notificationFor(context.notifications)
    const sent = await notificationFor(context.notifications)
    const exhausted = await notificationFor(context.notifications)
    const oldPending = await context.notifications.createDelivery(
      pending.id,
      'EMAIL',
      'PENDING',
    )
    const oldFailed = await context.notifications.createDelivery(
      failed.id,
      'EMAIL',
      'FAILED',
    )
    const recentPending = await context.notifications.createDelivery(
      sent.id,
      'EMAIL',
      'PENDING',
    )
    const maxedOut = await context.notifications.createDelivery(
      exhausted.id,
      'EMAIL',
      'FAILED',
    )

    Object.assign(oldPending, { createdAt: old, attempts: 1 })
    Object.assign(oldFailed, { createdAt: old, attempts: 2 })
    Object.assign(recentPending, { createdAt: recent })
    Object.assign(maxedOut, { createdAt: old, attempts: 5 })

    const { queue, enqueued } = captureQueue()
    const service = createNotificationDeliveryService({
      notifications: context.notifications,
      emailProvider: createDisabledEmailProvider(),
      whatsappProvider: createDisabledWhatsAppProvider(),
      queue,
      logger: { warn() {} },
    })

    const result = await service.sweep(new Date())

    expect(result.enqueued).toBe(2)
    expect(enqueued).toEqual([oldPending.id, oldFailed.id])
  })
})
