import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  createTestContext,
  seedAuthenticatedUser,
  TEST_PAYMENT_WEBHOOK_SECRET,
} from '../../test-utils/test-app.ts'

type TestContext = Awaited<ReturnType<typeof setup>>

interface TaskPayload {
  id: string
  status: string
  priority: string
  assignedEmployee: { id: string; email: string } | null
  order: { id: string; orderNumber: string; status: string }
  orderItem: { id: string; productName: string; quantity: number }
  material: { code: string } | null
  attachments: { id: string; downloadUrl: string }[]
}

interface TaskBody {
  data: { task: TaskPayload }
}

interface TaskListBody {
  data: {
    items: TaskPayload[]
    pagination: { total: number; totalPages: number }
  }
}

interface ErrorBody {
  error: { code: string; message: string }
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
  const manager = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'manager@example.com',
    role: 'MANAGER',
  })
  const employee = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'employee@example.com',
    role: 'EMPLOYEE',
  })
  const otherEmployee = await seedAuthenticatedUser(
    context.users,
    context.sessionService,
    {
      email: 'other-employee@example.com',
      role: 'EMPLOYEE',
    },
  )
  await context.customerService.ensureForUser(customerUser.user)
  const gold = await context.materials.findByCode('GOLD')

  if (!gold) {
    throw new Error('Default GOLD material missing')
  }

  const purity = gold.purities.find((item) => item.code === '18K')

  if (!purity) {
    throw new Error('Default 18K purity missing')
  }

  await context.rates.create({
    materialId: gold.id,
    pricePerGram: '100',
    currency: 'BRL',
    source: 'test',
    recordedAt: new Date(Date.now() - 1_000),
  })
  await context.rules.create({
    name: 'Global',
    materialLossAllowance: '0',
    laborCost: '100',
    additionalCosts: '0',
    marginPercentage: '0',
    manualAdjustment: '0',
    isActive: true,
  })
  const product = await context.productService.create({
    name: 'Gold Ring',
    productType: 'MATERIAL_BASED',
    isPublished: true,
    images: [],
    variants: [
      {
        name: '18K Gold Size 16',
        materialId: gold.id,
        purityId: purity.id,
        availableSizes: ['16'],
        estimatedWeightGrams: '10',
        isActive: true,
      },
    ],
  })
  const variantId = product.variants[0]?.id

  if (!variantId) {
    throw new Error('Product variant missing')
  }

  return {
    ...context,
    customerUser,
    manager,
    employee,
    otherEmployee,
    variantId,
  }
}

function signedWebhook(body: Record<string, unknown>): RequestInit {
  const raw = JSON.stringify(body)

  return {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-mock-signature': createHmac('sha256', TEST_PAYMENT_WEBHOOK_SECRET)
        .update(raw)
        .digest('hex'),
    },
    body: raw,
  }
}

async function confirmOrder(
  context: TestContext,
  paymentMethod: 'PIX' | 'PAYMENT_ON_PICKUP' = 'PIX',
) {
  const created = await context.app.request(
    '/api/v1/orders',
    requestInit('POST', context.customerUser.cookie, {
      items: [{ variantId: context.variantId, quantity: 2, size: '16' }],
      delivery: { method: 'PICKUP' },
      paymentMethod,
    }),
  )
  const createdBody = (await created.json()) as {
    data: { order: { id: string } }
  }
  const orderId = createdBody.data.order.id
  const payment = context.payments.records.find((item) => item.orderId === orderId)

  if (!payment) {
    throw new Error(`Payment for order ${orderId} not found`)
  }

  if (paymentMethod === 'PIX') {
    const event = {
      id: `evt_${orderId}`,
      type: 'PAYMENT_SUCCEEDED',
      data: {
        paymentId: payment.providerPaymentId,
        amount: '1700.0000',
        currency: 'BRL',
      },
    }
    const response = await context.app.request(
      '/api/v1/payments/webhook',
      signedWebhook(event),
    )

    if (response.status !== 200) {
      throw new Error(`Webhook failed with ${response.status}`)
    }
  } else {
    const response = await context.app.request(
      `/api/v1/dashboard/payments/${payment.id}/confirm`,
      requestInit('POST', context.manager.cookie, {}),
    )

    if (response.status !== 200) {
      throw new Error(`Manual confirmation failed with ${response.status}`)
    }
  }

  const task = context.productionTasks.records.find(
    (record) => record.orderItem.order.id === orderId,
  )

  if (!task) {
    throw new Error(`Production task for order ${orderId} not found`)
  }

  return { orderId, taskId: task.id }
}

async function assignTask(context: TestContext, taskId: string) {
  return context.app.request(
    `/api/v1/production/tasks/${taskId}/assign`,
    requestInit('POST', context.manager.cookie, {
      employeeId: context.employee.user.id,
    }),
  )
}

describe('production task routes', () => {
  it('generates one task per confirmed order item and exposes no pricing data', async () => {
    const context = await setup()
    const { orderId, taskId } = await confirmOrder(context)

    expect(context.productionTasks.records).toHaveLength(1)

    const listResponse = await context.app.request(
      `/api/v1/production/tasks?orderId=${orderId}`,
      requestInit('GET', context.manager.cookie),
    )
    const listBody = (await listResponse.json()) as TaskListBody
    const taskResponse = await context.app.request(
      `/api/v1/production/tasks/${taskId}`,
      requestInit('GET', context.manager.cookie),
    )
    const taskBody = (await taskResponse.json()) as TaskBody
    const raw = JSON.stringify(taskBody)

    expect(listResponse.status).toBe(200)
    expect(listBody.data.pagination.total).toBe(1)
    expect(listBody.data.items[0]?.status).toBe('WAITING')
    expect(taskResponse.status).toBe(200)
    expect(taskBody.data.task.order.id).toBe(orderId)
    expect(taskBody.data.task.orderItem.productName).toBe('Gold Ring')
    expect(taskBody.data.task.material?.code).toBe('GOLD')
    expect(raw).not.toContain('unitPrice')
    expect(raw).not.toContain('snapshot')
    expect(raw).not.toContain('totalPrice')
    expect(raw).not.toContain('materialCost')
  })

  it('keeps tasks private to their assigned employee', async () => {
    const context = await setup()
    const { taskId } = await confirmOrder(context)

    const unassigned = await context.app.request(
      '/api/v1/employee/tasks',
      requestInit('GET', context.employee.cookie),
    )
    const assigned = await assignTask(context, taskId)
    const employeeList = await context.app.request(
      '/api/v1/employee/tasks',
      requestInit('GET', context.employee.cookie),
    )
    const visible = await context.app.request(
      `/api/v1/employee/tasks/${taskId}`,
      requestInit('GET', context.employee.cookie),
    )
    const hidden = await context.app.request(
      `/api/v1/employee/tasks/${taskId}`,
      requestInit('GET', context.otherEmployee.cookie),
    )
    const sharedHidden = await context.app.request(
      `/api/v1/production/tasks/${taskId}`,
      requestInit('GET', context.otherEmployee.cookie),
    )
    const assignedBody = (await assigned.json()) as TaskBody
    const listBody = (await employeeList.json()) as TaskListBody

    expect(unassigned.status).toBe(200)
    expect(((await unassigned.json()) as TaskListBody).data.pagination.total).toBe(0)
    expect(assigned.status).toBe(200)
    expect(assignedBody.data.task.status).toBe('ASSIGNED')
    expect(assignedBody.data.task.assignedEmployee?.email).toBe('employee@example.com')
    expect(visible.status).toBe(200)
    expect(listBody.data.pagination.total).toBe(1)
    expect(hidden.status).toBe(404)
    expect(sharedHidden.status).toBe(404)
  })

  it('tracks multiple order items independently and only readies the full order', async () => {
    const context = await setup()
    const created = await context.app.request(
      '/api/v1/orders',
      requestInit('POST', context.customerUser.cookie, {
        items: [
          { variantId: context.variantId, quantity: 1, size: '16' },
          { variantId: context.variantId, quantity: 1, size: '16' },
        ],
        delivery: { method: 'PICKUP' },
        paymentMethod: 'PIX',
      }),
    )
    const createdBody = (await created.json()) as {
      data: { order: { id: string } }
    }
    const orderId = createdBody.data.order.id
    const payment = context.payments.records.find((item) => item.orderId === orderId)

    if (!payment) {
      throw new Error('Payment missing')
    }

    await context.app.request(
      '/api/v1/payments/webhook',
      signedWebhook({
        id: `evt_multi_${orderId}`,
        type: 'PAYMENT_SUCCEEDED',
        data: {
          paymentId: payment.providerPaymentId,
          amount: '1700.0000',
          currency: 'BRL',
        },
      }),
    )

    const tasks = context.productionTasks.records.filter(
      (task) => task.orderItem.order.id === orderId,
    )

    expect(tasks).toHaveLength(2)

    for (const task of tasks) {
      await assignTask(context, task.id)
      await context.app.request(
        `/api/v1/production/tasks/${task.id}/status`,
        requestInit('PATCH', context.employee.cookie, {
          status: 'IN_PROGRESS',
        }),
      )
      await context.app.request(
        `/api/v1/production/tasks/${task.id}/status`,
        requestInit('PATCH', context.employee.cookie, {
          status: 'QUALITY_CHECK',
        }),
      )
    }

    await context.app.request(
      `/api/v1/production/tasks/${tasks[0]!.id}/status`,
      requestInit('PATCH', context.manager.cookie, { status: 'COMPLETED' }),
    )

    const afterFirst = context.orders.records.find((order) => order.id === orderId)
    const statusAfterFirst = afterFirst?.status

    await context.app.request(
      `/api/v1/production/tasks/${tasks[1]!.id}/status`,
      requestInit('PATCH', context.manager.cookie, { status: 'COMPLETED' }),
    )

    const afterSecond = context.orders.records.find((order) => order.id === orderId)

    expect(statusAfterFirst).toBe('IN_PRODUCTION')
    expect(afterSecond?.status).toBe('READY')
  })

  it('moves the order through production and lets only managers finish quality check', async () => {
    const context = await setup()
    const { orderId, taskId } = await confirmOrder(context)
    await assignTask(context, taskId)

    const started = await context.app.request(
      `/api/v1/production/tasks/${taskId}/status`,
      requestInit('PATCH', context.employee.cookie, { status: 'IN_PROGRESS' }),
    )
    const orderStatusAfterStart = context.orders.records.find(
      (order) => order.id === orderId,
    )?.status

    const submitted = await context.app.request(
      `/api/v1/production/tasks/${taskId}/status`,
      requestInit('PATCH', context.employee.cookie, { status: 'QUALITY_CHECK' }),
    )
    const employeeComplete = await context.app.request(
      `/api/v1/production/tasks/${taskId}/status`,
      requestInit('PATCH', context.employee.cookie, { status: 'COMPLETED' }),
    )
    const managerComplete = await context.app.request(
      `/api/v1/production/tasks/${taskId}/status`,
      requestInit('PATCH', context.manager.cookie, {
        status: 'COMPLETED',
        note: 'Inspected',
      }),
    )
    const orderReady = context.orders.records.find((order) => order.id === orderId)

    expect(started.status).toBe(200)
    expect(orderStatusAfterStart).toBe('IN_PRODUCTION')
    expect(submitted.status).toBe(200)
    expect(employeeComplete.status).toBe(403)
    expect(managerComplete.status).toBe(200)
    expect(orderReady?.status).toBe('READY')
  })

  it('emits notifications as production progresses to order ready', async () => {
    const context = await setup()
    const { taskId } = await confirmOrder(context)
    await assignTask(context, taskId)

    await context.app.request(
      `/api/v1/production/tasks/${taskId}/status`,
      requestInit('PATCH', context.employee.cookie, { status: 'IN_PROGRESS' }),
    )
    await context.app.request(
      `/api/v1/production/tasks/${taskId}/status`,
      requestInit('PATCH', context.employee.cookie, { status: 'QUALITY_CHECK' }),
    )
    await context.app.request(
      `/api/v1/production/tasks/${taskId}/status`,
      requestInit('PATCH', context.manager.cookie, {
        status: 'COMPLETED',
        note: 'Inspected',
      }),
    )

    const types = new Set(
      context.notifications.records.map((notification) => notification.type),
    )
    const assigned = context.notifications.records.find(
      (notification) => notification.type === 'PRODUCTION_ASSIGNED',
    )

    expect(types).toContain('NEW_ORDER')
    expect(types).toContain('PAYMENT_CONFIRMED')
    expect(types).toContain('PRODUCTION_ASSIGNED')
    expect(types).toContain('PRODUCTION_STARTED')
    expect(types).toContain('PRODUCTION_COMPLETED')
    expect(types).toContain('ORDER_READY')
    expect(assigned?.userId).toBe(context.employee.user.id)
  })

  it('blocks READY until every production task is complete', async () => {
    const context = await setup()
    const { orderId } = await confirmOrder(context)

    const started = await context.app.request(
      `/api/v1/dashboard/orders/${orderId}/status`,
      requestInit('PATCH', context.manager.cookie, { status: 'IN_PRODUCTION' }),
    )
    const ready = await context.app.request(
      `/api/v1/dashboard/orders/${orderId}/status`,
      requestInit('PATCH', context.manager.cookie, { status: 'READY' }),
    )
    const body = (await ready.json()) as ErrorBody

    expect(started.status).toBe(200)
    expect(ready.status).toBe(409)
    expect(body.error.code).toBe('CONFLICT')
  })

  it('records assignment, priority, note and status history', async () => {
    const context = await setup()
    const { taskId } = await confirmOrder(context)
    await assignTask(context, taskId)

    const updated = await context.app.request(
      `/api/v1/production/tasks/${taskId}`,
      requestInit('PATCH', context.manager.cookie, {
        priority: 'HIGH',
        dueDate: new Date(Date.now() + 86_400_000).toISOString(),
        productionInstructions: 'Polish twice',
      }),
    )
    const note = await context.app.request(
      `/api/v1/production/tasks/${taskId}/activities`,
      requestInit('POST', context.employee.cookie, {
        type: 'NOTE',
        description: 'Stone setting started',
      }),
    )
    const history = await context.app.request(
      `/api/v1/production/tasks/${taskId}/history`,
      requestInit('GET', context.employee.cookie),
    )
    const updatedBody = (await updated.json()) as TaskBody
    const historyBody = (await history.json()) as {
      data: { items: { type: string }[]; pagination: { total: number } }
    }
    const types = historyBody.data.items.map((item) => item.type)

    expect(updated.status).toBe(200)
    expect(updatedBody.data.task.priority).toBe('HIGH')
    expect(note.status).toBe(201)
    expect(history.status).toBe(200)
    expect(types).toContain('TASK_CREATED')
    expect(types).toContain('ASSIGNED')
    expect(types).toContain('PRIORITY_CHANGED')
    expect(types).toContain('DUE_DATE_CHANGED')
    expect(types).toContain('INSTRUCTIONS_UPDATED')
    expect(types).toContain('NOTE_ADDED')
  })

  it('uploads and downloads production images for the assigned employee', async () => {
    const context = await setup()
    const { taskId } = await confirmOrder(context)
    await assignTask(context, taskId)
    const image = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
    const form = new FormData()
    form.append('file', new File([image], 'progress.jpg', { type: 'image/jpeg' }))

    const upload = await context.app.request(
      `/api/v1/production/tasks/${taskId}/attachments`,
      {
        method: 'POST',
        headers: { cookie: context.employee.cookie },
        body: form,
      },
    )
    const uploadBody = (await upload.json()) as {
      data: {
        attachment: { id: string; originalName: string; downloadUrl: string }
      }
    }
    const download = await context.app.request(
      `/api/v1/production/tasks/${taskId}/attachments/${uploadBody.data.attachment.id}`,
      requestInit('GET', context.manager.cookie),
    )
    const nonImageForm = new FormData()
    nonImageForm.append(
      'file',
      new File(['plain text'], 'notes.txt', { type: 'text/plain' }),
    )
    const nonImage = await context.app.request(
      `/api/v1/production/tasks/${taskId}/attachments`,
      {
        method: 'POST',
        headers: { cookie: context.employee.cookie },
        body: nonImageForm,
      },
    )

    expect(upload.status).toBe(201)
    expect(uploadBody.data.attachment.originalName).toBe('progress.jpg')
    expect(download.status).toBe(200)
    expect(download.headers.get('content-type')).toBe('image/jpeg')
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(image)
    expect(nonImage.status).toBe(400)
  })

  it('blocks production changes after order cancellation', async () => {
    const context = await setup()
    const { orderId, taskId } = await confirmOrder(context)
    await assignTask(context, taskId)

    await context.app.request(
      `/api/v1/dashboard/orders/${orderId}/status`,
      requestInit('PATCH', context.manager.cookie, { status: 'CANCELLED' }),
    )
    const response = await context.app.request(
      `/api/v1/production/tasks/${taskId}/status`,
      requestInit('PATCH', context.employee.cookie, { status: 'IN_PROGRESS' }),
    )
    const body = (await response.json()) as ErrorBody

    expect(response.status).toBe(409)
    expect(body.error.code).toBe('CONFLICT')
  })

  it('generates tasks after manual payment confirmation', async () => {
    const context = await setup()
    const { orderId } = await confirmOrder(context, 'PAYMENT_ON_PICKUP')

    expect(context.productionTasks.records).toHaveLength(1)
    expect(context.productionTasks.records[0]?.orderItem.order.id).toBe(orderId)
  })

  it('keeps webhook retries idempotent and repairs missing tasks', async () => {
    const context = await setup()
    const { orderId } = await confirmOrder(context)
    const payment = context.payments.records.find((item) => item.orderId === orderId)

    if (!payment) {
      throw new Error('Payment missing')
    }

    const event = {
      id: `evt_${orderId}`,
      type: 'PAYMENT_SUCCEEDED',
      data: {
        paymentId: payment.providerPaymentId,
        amount: '1700.0000',
        currency: 'BRL',
      },
    }

    context.productionTasks.records.splice(0)
    const replay = await context.app.request(
      '/api/v1/payments/webhook',
      signedWebhook(event),
    )
    const replayBody = (await replay.json()) as {
      data: { result: { duplicate: boolean } }
    }

    expect(replay.status).toBe(200)
    expect(replayBody.data.result.duplicate).toBe(true)
    expect(context.productionTasks.records).toHaveLength(1)
  })
})
