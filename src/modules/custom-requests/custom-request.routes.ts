import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { env } from '../../config/env.ts'
import { successResponse, errorResponse } from '../../shared/http/response.ts'
import type { AppEnv } from '../../shared/types/hono.ts'
import { createRequireAuth, createRequirePermission } from '../../shared/middleware/auth.ts'
import { PERMISSIONS } from '../../shared/auth/permissions.ts'
import { ERROR_CODES, ValidationError } from '../../shared/errors/app-error.ts'
import { parseJson, parseParams, parseQuery } from '../../shared/validation/validate.ts'
import type { SessionService } from '../auth/session.service.ts'
import type { CustomRequestService } from './custom-request.service.ts'
import {
  createCustomRequestSchema,
  customRequestAttachmentParamSchema,
  customRequestIdParamSchema,
  customRequestListQuerySchema,
  updateCustomRequestStatusSchema,
} from './custom-request.schemas.ts'

export interface CustomRequestRouteDeps {
  customRequestService: CustomRequestService
  sessionService: SessionService
}

export function createCustomRequestRoutes({
  customRequestService,
  sessionService,
}: CustomRequestRouteDeps) {
  const routes = new Hono<AppEnv>()
  const requireAuth = createRequireAuth(sessionService)
  const requireCreate = createRequirePermission(PERMISSIONS.CUSTOM_REQUESTS_CREATE_OWN)
  const requireRead = createRequirePermission(
    PERMISSIONS.CUSTOM_REQUESTS_READ_OWN,
    PERMISSIONS.CUSTOM_REQUESTS_MANAGE,
  )
  const requireManage = createRequirePermission(PERMISSIONS.CUSTOM_REQUESTS_MANAGE)
  const uploadLimit = bodyLimit({
    maxSize: env.STORAGE_MAX_FILE_BYTES + 1_000_000,
    onError: (c) =>
      c.json(
        errorResponse(ERROR_CODES.PAYLOAD_TOO_LARGE, 'Uploaded file exceeds the maximum allowed size'),
        413,
      ),
  })

  routes.post('/', requireAuth, requireCreate, async (c) => {
    const input = await parseJson(c, createCustomRequestSchema)
    const customRequest = await customRequestService.create(c.get('user'), input)

    return c.json(
      successResponse({ customRequest }, 'Custom request submitted successfully'),
      201,
    )
  })

  routes.get('/', requireAuth, requireRead, async (c) => {
    const query = parseQuery(c, customRequestListQuerySchema)
    const result = await customRequestService.list(c.get('user'), query)

    return c.json(successResponse(result, 'Custom requests retrieved successfully'))
  })

  routes.patch('/:id/status', requireAuth, requireManage, async (c) => {
    const { id } = parseParams(c, customRequestIdParamSchema)
    const input = await parseJson(c, updateCustomRequestStatusSchema)
    const customRequest = await customRequestService.updateStatus(c.get('user'), id, input)

    return c.json(successResponse({ customRequest }, 'Custom request updated successfully'))
  })

  routes.post('/:id/attachments', requireAuth, requireCreate, uploadLimit, async (c) => {
    const { id } = parseParams(c, customRequestIdParamSchema)
    const body = await c.req.parseBody()
    const file = body['file']

    if (!(file instanceof File)) {
      throw new ValidationError('A file field is required')
    }

    const attachment = await customRequestService.addAttachment(c.get('user'), id, file)

    return c.json(successResponse({ attachment }, 'Attachment uploaded successfully'), 201)
  })

  routes.get('/:id/attachments/:attachmentId', requireAuth, requireRead, async (c) => {
    const { id, attachmentId } = parseParams(c, customRequestAttachmentParamSchema)
    const { attachment, stream } = await customRequestService.getAttachment(
      c.get('user'),
      id,
      attachmentId,
    )
    const filename = attachment.originalName.replace(/["\\\r\n]/g, '_')

    return c.body(stream, 200, {
      'Content-Type': attachment.mimeType,
      'Content-Length': String(attachment.sizeBytes),
      'Content-Disposition': `inline; filename="${filename}"`,
      'Cache-Control': 'private, max-age=0, must-revalidate',
    })
  })

  routes.get('/:id', requireAuth, requireRead, async (c) => {
    const { id } = parseParams(c, customRequestIdParamSchema)
    const customRequest = await customRequestService.getById(c.get('user'), id)

    return c.json(successResponse({ customRequest }, 'Custom request retrieved successfully'))
  })

  return routes
}
