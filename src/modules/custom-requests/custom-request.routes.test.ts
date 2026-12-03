import { describe, expect, it } from 'vitest'
import { createTestContext, seedAuthenticatedUser } from '../../test-utils/test-app.ts'

type TestContext = ReturnType<typeof createTestContext>

interface CustomRequestBody {
  data: {
    customRequest: {
      id: string
      status: string
      jewelryType: string
      customer: { email: string }
      attachments: Array<{ id: string; originalName: string; downloadUrl: string }>
    }
  }
}

interface AttachmentBody {
  data: {
    attachment: { id: string; originalName: string; downloadUrl: string }
  }
}

interface CustomRequestListBody {
  data: {
    items: Array<{ id: string; status: string }>
    pagination: { total: number }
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

async function createRequest(context: TestContext, cookie: string, overrides = {}) {
  const response = await context.app.request(
    '/api/v1/custom-requests',
    requestInit('POST', cookie, {
      jewelryType: 'Engagement ring',
      description: 'A custom gold ring with an oval sapphire.',
      ...overrides,
    }),
  )
  const body = (await response.json()) as CustomRequestBody & ErrorBody

  return { response, body }
}

async function setup() {
  const context = createTestContext()
  const customer = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'customer@example.com',
    role: 'CUSTOMER',
  })
  const otherCustomer = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'other@example.com',
    role: 'CUSTOMER',
  })
  const manager = await seedAuthenticatedUser(context.users, context.sessionService, {
    email: 'manager@example.com',
    role: 'MANAGER',
  })

  return { ...context, customer, otherCustomer, manager }
}

describe('custom request routes', () => {
  it('lets a customer create and list their own requests', async () => {
    const context = await setup()

    const created = await createRequest(context, context.customer.cookie)

    expect(created.response.status).toBe(201)
    expect(created.body.data.customRequest.status).toBe('PENDING')
    expect(created.body.data.customRequest.customer.email).toBe('customer@example.com')

    const listResponse = await context.app.request(
      '/api/v1/custom-requests',
      requestInit('GET', context.customer.cookie),
    )
    const listBody = (await listResponse.json()) as CustomRequestListBody

    expect(listResponse.status).toBe(200)
    expect(listBody.data.items).toHaveLength(1)
    expect(listBody.data.pagination.total).toBe(1)
  })

  it('hides other customers requests', async () => {
    const context = await setup()
    const created = await createRequest(context, context.customer.cookie)

    const response = await context.app.request(
      `/api/v1/custom-requests/${created.body.data.customRequest.id}`,
      requestInit('GET', context.otherCustomer.cookie),
    )

    expect(response.status).toBe(404)
  })

  it('lets managers list and review requests', async () => {
    const context = await setup()
    const created = await createRequest(context, context.customer.cookie)

    const listResponse = await context.app.request(
      '/api/v1/custom-requests?status=PENDING',
      requestInit('GET', context.manager.cookie),
    )
    const listBody = (await listResponse.json()) as CustomRequestListBody

    expect(listResponse.status).toBe(200)
    expect(listBody.data.items).toHaveLength(1)

    const updateResponse = await context.app.request(
      `/api/v1/custom-requests/${created.body.data.customRequest.id}/status`,
      requestInit('PATCH', context.manager.cookie, { status: 'UNDER_REVIEW' }),
    )
    const updateBody = (await updateResponse.json()) as CustomRequestBody

    expect(updateResponse.status).toBe(200)
    expect(updateBody.data.customRequest.status).toBe('UNDER_REVIEW')
  })

  it('blocks staff from creating customer requests', async () => {
    const context = await setup()

    const response = await context.app.request(
      '/api/v1/custom-requests',
      requestInit('POST', context.manager.cookie, {
        jewelryType: 'Ring',
        description: 'Manager should not create a request.',
      }),
    )

    expect(response.status).toBe(403)
  })

  it('uploads and downloads image attachments', async () => {
    const context = await setup()
    const created = await createRequest(context, context.customer.cookie)
    const requestId = created.body.data.customRequest.id
    const image = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
    const form = new FormData()
    form.append('file', new File([image], 'reference.jpg', { type: 'image/jpeg' }))

    const uploadResponse = await context.app.request(
      `/api/v1/custom-requests/${requestId}/attachments`,
      {
        method: 'POST',
        headers: { cookie: context.customer.cookie },
        body: form,
      },
    )
    const uploadBody = (await uploadResponse.json()) as AttachmentBody

    expect(uploadResponse.status).toBe(201)
    expect(uploadBody.data.attachment.originalName).toBe('reference.jpg')
    expect(uploadBody.data.attachment.downloadUrl).toContain(requestId)

    const downloadResponse = await context.app.request(
      `/api/v1/custom-requests/${requestId}/attachments/${uploadBody.data.attachment.id}`,
      requestInit('GET', context.customer.cookie),
    )

    expect(downloadResponse.status).toBe(200)
    expect(downloadResponse.headers.get('content-type')).toBe('image/jpeg')
    expect(new Uint8Array(await downloadResponse.arrayBuffer())).toEqual(image)
  })

  it('rejects non-image attachments', async () => {
    const context = await setup()
    const created = await createRequest(context, context.customer.cookie)
    const form = new FormData()
    form.append('file', new File(['not an image'], 'notes.txt', { type: 'text/plain' }))

    const response = await context.app.request(
      `/api/v1/custom-requests/${created.body.data.customRequest.id}/attachments`,
      {
        method: 'POST',
        headers: { cookie: context.customer.cookie },
        body: form,
      },
    )
    const body = (await response.json()) as ErrorBody

    expect(response.status).toBe(400)
    expect(body.error.code).toBe('VALIDATION_ERROR')
  })

  it('blocks attachments after review is closed', async () => {
    const context = await setup()
    const created = await createRequest(context, context.customer.cookie)
    const requestId = created.body.data.customRequest.id

    await context.app.request(
      `/api/v1/custom-requests/${requestId}/status`,
      requestInit('PATCH', context.manager.cookie, { status: 'REJECTED' }),
    )

    const form = new FormData()
    form.append(
      'file',
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'reference.jpg', {
        type: 'image/jpeg',
      }),
    )
    const response = await context.app.request(
      `/api/v1/custom-requests/${requestId}/attachments`,
      {
        method: 'POST',
        headers: { cookie: context.customer.cookie },
        body: form,
      },
    )

    expect(response.status).toBe(409)
  })
})
