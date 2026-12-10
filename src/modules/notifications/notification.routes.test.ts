import { describe, expect, it } from 'vitest'
import {
  createTestContext,
  seedAuthenticatedUser,
} from '../../test-utils/test-app.ts'

interface ErrorBody {
  error: { code: string; message: string }
}

interface ListBody {
  data: {
    items: { id: string; type: string; readAt: string | null; isRead: boolean }[]
    unreadCount: number
    pagination: { page: number; pageSize: number; total: number; totalPages: number }
  }
}

interface PreferencesBody {
  data: {
    preferences: {
      type: string
      emailEnabled: boolean
      whatsappEnabled: boolean
    }[]
  }
}

function requestInit(method: string, cookie?: string, body?: unknown): RequestInit {
  return {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(cookie ? { cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }
}

async function setup() {
  const context = createTestContext()
  const customerUser = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'customer@example.com',
    role: 'CUSTOMER',
  })
  const otherUser = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'owner@example.com',
    role: 'OWNER',
  })
  const customer = await context.customerService.ensureForUser(customerUser.user)

  await context.notificationService.publish({
    type: 'NEW_ORDER',
    orderId: 'order-1',
    orderNumber: 'ORD-1',
    customerId: customer.id,
    total: '100.00',
    currency: 'BRL',
  })
  await context.notificationService.publish({
    type: 'PAYMENT_CONFIRMED',
    orderId: 'order-1',
    orderNumber: 'ORD-1',
    customerId: customer.id,
    amount: '100.00',
    currency: 'BRL',
  })

  return { ...context, customerUser, otherUser, customer }
}

describe('notification routes', () => {
  it('requires authentication', async () => {
    const context = await setup()
    const response = await context.app.request('/api/v1/notifications')

    expect(response.status).toBe(401)
  })

  it('lists only the authenticated user notifications with unread counts', async () => {
    const context = await setup()
    const response = await context.app.request(
      '/api/v1/notifications',
      requestInit('GET', context.customerUser.cookie),
    )
    const body = (await response.json()) as ListBody

    expect(response.status).toBe(200)
    expect(body.data.items).toHaveLength(1)
    expect(body.data.items[0]?.type).toBe('PAYMENT_CONFIRMED')
    expect(body.data.unreadCount).toBe(1)
    expect(body.data.pagination).toMatchObject({ page: 1, pageSize: 20, total: 1, totalPages: 1 })
  })

  it('marks one notification as read and returns not found for another user', async () => {
    const context = await setup()
    const notification = context.notifications.records.find(
      (item) => item.userId === context.customerUser.user.id,
    )

    if (!notification) {
      throw new Error('Customer notification missing')
    }

    const own = await context.app.request(
      `/api/v1/notifications/${notification.id}/read`,
      requestInit('PATCH', context.customerUser.cookie),
    )
    const ownBody = (await own.json()) as {
      data: { notification: { id: string; isRead: boolean; readAt: string } }
    }

    expect(own.status).toBe(200)
    expect(ownBody.data.notification.id).toBe(notification.id)
    expect(ownBody.data.notification.isRead).toBe(true)
    expect(ownBody.data.notification.readAt).toBeTruthy()

    const staffNotification = context.notifications.records.find(
      (item) => item.userId === context.otherUser.user.id,
    )

    if (!staffNotification) {
      throw new Error('Staff notification missing')
    }

    const other = await context.app.request(
      `/api/v1/notifications/${staffNotification.id}/read`,
      requestInit('PATCH', context.customerUser.cookie),
    )

    expect(other.status).toBe(404)
  })

  it('marks all notifications as read and supports unread filtering', async () => {
    const context = await setup()
    const readAll = await context.app.request(
      '/api/v1/notifications/read-all',
      requestInit('POST', context.customerUser.cookie),
    )
    const readAllBody = (await readAll.json()) as { data: { updated: number } }

    expect(readAll.status).toBe(200)
    expect(readAllBody.data.updated).toBe(1)

    const unread = await context.app.request(
      '/api/v1/notifications?unreadOnly=true',
      requestInit('GET', context.customerUser.cookie),
    )
    const unreadBody = (await unread.json()) as ListBody

    expect(unread.status).toBe(200)
    expect(unreadBody.data.items).toHaveLength(0)
    expect(unreadBody.data.unreadCount).toBe(0)
  })

  it('returns notification preferences with defaults and persists updates', async () => {
    const context = await setup()
    const initial = await context.app.request(
      '/api/v1/notifications/preferences',
      requestInit('GET', context.customerUser.cookie),
    )
    const initialBody = (await initial.json()) as PreferencesBody

    expect(initial.status).toBe(200)
    expect(initialBody.data.preferences).toHaveLength(10)
    expect(
      initialBody.data.preferences.every(
        (preference) => preference.emailEnabled && !preference.whatsappEnabled,
      ),
    ).toBe(true)

    const update = await context.app.request(
      '/api/v1/notifications/preferences',
      requestInit('PATCH', context.customerUser.cookie, {
        preferences: [
          { type: 'PAYMENT_CONFIRMED', emailEnabled: false, whatsappEnabled: true },
        ],
      }),
    )
    const updateBody = (await update.json()) as PreferencesBody
    const paymentPreference = updateBody.data.preferences.find(
      (preference) => preference.type === 'PAYMENT_CONFIRMED',
    )

    expect(update.status).toBe(200)
    expect(paymentPreference).toEqual({
      type: 'PAYMENT_CONFIRMED',
      emailEnabled: false,
      whatsappEnabled: true,
    })

    const persisted = await context.app.request(
      '/api/v1/notifications/preferences',
      requestInit('GET', context.customerUser.cookie),
    )
    const persistedBody = (await persisted.json()) as PreferencesBody

    expect(
      persistedBody.data.preferences.find(
        (preference) => preference.type === 'PAYMENT_CONFIRMED',
      ),
    ).toEqual(paymentPreference)
  })

  it('rejects invalid preference payloads and notification ids', async () => {
    const context = await setup()
    const emptyPreference = await context.app.request(
      '/api/v1/notifications/preferences',
      requestInit('PATCH', context.customerUser.cookie, {
        preferences: [{ type: 'PAYMENT_CONFIRMED' }],
      }),
    )
    const emptyBody = (await emptyPreference.json()) as ErrorBody

    expect(emptyPreference.status).toBe(400)
    expect(emptyBody.error.code).toBe('VALIDATION_ERROR')

    const badId = await context.app.request(
      '/api/v1/notifications/not-a-uuid/read',
      requestInit('PATCH', context.customerUser.cookie),
    )
    const badIdBody = (await badId.json()) as ErrorBody

    expect(badId.status).toBe(400)
    expect(badIdBody.error.code).toBe('VALIDATION_ERROR')
  })
})
