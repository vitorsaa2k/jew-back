import { describe, expect, it } from 'vitest'
import { createNotificationService } from './notification.service.ts'
import type { NotificationDeliveryQueue } from './notification-delivery.queue.ts'
import { createMockEmailProvider } from '../../integrations/email/mock-email.provider.ts'
import { createDisabledWhatsAppProvider } from '../../integrations/messaging/disabled-whatsapp.provider.ts'
import type { NotificationEvent } from './notification.types.ts'
import {
  createTestContext,
  seedAuthenticatedUser,
} from '../../test-utils/test-app.ts'

function setup() {
  const context = createTestContext()
  const enqueued: string[] = []
  const queue: NotificationDeliveryQueue = {
    async enqueueDelivery(deliveryId) {
      enqueued.push(deliveryId)
    },
  }
  const service = createNotificationService({
    notifications: context.notifications,
    customers: context.customers,
    users: context.users,
    emailProvider: createMockEmailProvider({
      from: 'no-reply@example.com',
      logger: { info() {} },
    }),
    whatsappProvider: createDisabledWhatsAppProvider(),
    deliveryQueue: queue,
    logger: { warn() {} },
  })

  return { ...context, service, enqueued }
}

const newOrderEvent: NotificationEvent = {
  type: 'NEW_ORDER',
  orderId: 'order-1',
  orderNumber: 'ORD-1',
  customerId: 'customer-1',
  total: '100.00',
  currency: 'BRL',
}

describe('NotificationService', () => {
  it('notifies active owners and managers for new orders', async () => {
    const context = setup()
    const owner = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'owner@example.com',
      role: 'OWNER',
    })
    const manager = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'manager@example.com',
      role: 'MANAGER',
    })
    await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'employee@example.com',
      role: 'EMPLOYEE',
    })
    await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'inactive-manager@example.com',
      role: 'MANAGER',
      isActive: false,
    })
    const customerUser = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'customer@example.com',
      role: 'CUSTOMER',
    })
    const customer = await context.customerService.ensureForUser(customerUser.user)

    await context.service.publish({
      ...newOrderEvent,
      customerId: customer.id,
    })

    const notifications = context.notifications.records
    expect(notifications).toHaveLength(2)
    expect(notifications.map((item) => item.userId).sort()).toEqual(
      [owner.user.id, manager.user.id].sort(),
    )
    expect(notifications.every((item) => item.type === 'NEW_ORDER')).toBe(true)
    expect(notifications.every((item) => item.deliveries.length === 1)).toBe(true)
    expect(notifications.every((item) => item.deliveries[0]?.channel === 'EMAIL')).toBe(true)
    expect(notifications.every((item) => item.deliveries[0]?.status === 'PENDING')).toBe(true)
    expect(context.enqueued).toHaveLength(2)
  })

  it('routes customer events to the owning customer and honors preferences', async () => {
    const context = setup()
    await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'owner@example.com',
      role: 'OWNER',
    })
    const customerUser = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'customer@example.com',
      role: 'CUSTOMER',
    })
    const customer = await context.customerService.ensureForUser(customerUser.user)
    await context.customers.update(customer.id, { phone: '+5511999999999' })

    await context.service.publish({
      type: 'PAYMENT_CONFIRMED',
      orderId: 'order-2',
      orderNumber: 'ORD-2',
      customerId: customer.id,
      amount: '50.00',
      currency: 'BRL',
    })

    expect(context.notifications.records).toHaveLength(1)
    expect(context.notifications.records[0]?.userId).toBe(customerUser.user.id)
    expect(context.notifications.records[0]?.deliveries).toHaveLength(1)
    expect(context.notifications.records[0]?.deliveries[0]?.channel).toBe('EMAIL')

    await context.service.updatePreferences(customerUser.user, {
      preferences: [
        { type: 'ORDER_READY', emailEnabled: false, whatsappEnabled: true },
      ],
    })

    await context.service.publish({
      type: 'ORDER_READY',
      orderId: 'order-3',
      orderNumber: 'ORD-3',
      customerId: customer.id,
    })

    const ready = context.notifications.records.find((item) => item.type === 'ORDER_READY')

    expect(ready?.userId).toBe(customerUser.user.id)
    expect(ready?.deliveries).toHaveLength(1)
    expect(ready?.deliveries[0]?.channel).toBe('WHATSAPP')
    expect(ready?.deliveries[0]?.status).toBe('SKIPPED')
  })

  it('deduplicates repeated events for the same recipient', async () => {
    const context = setup()
    await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'owner@example.com',
      role: 'OWNER',
    })
    const customerUser = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'customer@example.com',
      role: 'CUSTOMER',
    })
    const customer = await context.customerService.ensureForUser(customerUser.user)
    const event: NotificationEvent = {
      type: 'PAYMENT_CONFIRMED',
      orderId: 'order-4',
      orderNumber: 'ORD-4',
      customerId: customer.id,
      amount: '75.00',
      currency: 'BRL',
    }

    await context.service.publish(event)
    await context.service.publish(event)

    expect(context.notifications.records).toHaveLength(1)
    expect(context.notifications.records[0]?.deliveries).toHaveLength(1)
    expect(context.enqueued).toHaveLength(1)
  })

  it('notifies only the assigned employee for assignment events', async () => {
    const context = setup()
    const employee = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'employee@example.com',
      role: 'EMPLOYEE',
    })
    await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'owner@example.com',
      role: 'OWNER',
    })

    await context.service.publish({
      type: 'PRODUCTION_ASSIGNED',
      taskId: 'task-1',
      employeeId: employee.user.id,
      orderNumber: 'ORD-5',
      itemName: 'Gold Ring',
      assignedAt: new Date('2026-01-01T00:00:00.000Z'),
    })

    expect(context.notifications.records).toHaveLength(1)
    expect(context.notifications.records[0]?.userId).toBe(employee.user.id)
    expect(context.notifications.records[0]?.type).toBe('PRODUCTION_ASSIGNED')
  })

  it('notifies active staff when a production problem is reported', async () => {
    const context = setup()
    const owner = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'owner@example.com',
      role: 'OWNER',
    })
    const manager = await seedAuthenticatedUser(context.users, context.sessionService, {
      email: 'manager@example.com',
      role: 'MANAGER',
    })

    await context.service.publish({
      type: 'PRODUCTION_PROBLEM',
      taskId: 'task-2',
      activityId: 'activity-1',
      orderId: 'order-6',
      orderNumber: 'ORD-6',
      customerId: 'customer-6',
      itemName: 'Gold Ring',
      description: 'Casting defect',
    })

    expect(context.notifications.records.map((item) => item.userId).sort()).toEqual(
      [owner.user.id, manager.user.id].sort(),
    )
    expect(context.notifications.records[0]?.type).toBe('PRODUCTION_PROBLEM')
  })
})
