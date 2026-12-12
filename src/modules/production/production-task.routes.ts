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
import type { ProductionTaskService } from './production-task.service.ts'
import {
  assignProductionTaskSchema,
  createProductionActivitySchema,
  employeeTaskListQuerySchema,
  productionActivityListQuerySchema,
  productionTaskAttachmentParamSchema,
  productionTaskIdParamSchema,
  productionTaskListQuerySchema,
  updateProductionTaskSchema,
  updateProductionTaskStatusSchema,
} from './production-task.schemas.ts'

export interface ProductionTaskRouteDeps {
  productionTaskService: ProductionTaskService
  sessionService: SessionService
}

export function createProductionTaskRoutes({
  productionTaskService,
  sessionService,
}: ProductionTaskRouteDeps) {
  const routes = new Hono<AppEnv>()
  const requireManage = createRequirePermission(PERMISSIONS.PRODUCTION_MANAGE)
  const requireRead = createRequirePermission(
    PERMISSIONS.PRODUCTION_MANAGE,
    PERMISSIONS.PRODUCTION_TASKS_READ_ASSIGNED,
  )
  const requireUpdate = createRequirePermission(
    PERMISSIONS.PRODUCTION_MANAGE,
    PERMISSIONS.PRODUCTION_TASKS_UPDATE_ASSIGNED,
  )
  const requireNotes = createRequirePermission(
    PERMISSIONS.PRODUCTION_MANAGE,
    PERMISSIONS.PRODUCTION_NOTES_CREATE_ASSIGNED,
  )
  const uploadLimit = bodyLimit({
    maxSize: env.STORAGE_MAX_FILE_BYTES + 1_000_000,
    onError: (c) =>
      c.json(
        errorResponse(ERROR_CODES.PAYLOAD_TOO_LARGE, 'Uploaded file exceeds the maximum allowed size'),
        413,
      ),
  })

  routes.use('*', createRequireAuth(sessionService))

  routes.get('/', requireManage, async (c) => {
    const query = parseQuery(c, productionTaskListQuerySchema)
    const result = await productionTaskService.listAll(query)

    return c.json(successResponse(result, 'Production tasks retrieved successfully'))
  })

  routes.post('/:id/assign', requireManage, async (c) => {
    const { id } = parseParams(c, productionTaskIdParamSchema)
    const input = await parseJson(c, assignProductionTaskSchema)
    const task = await productionTaskService.assign(c.get('user'), id, input)

    return c.json(successResponse({ task }, 'Production task assigned successfully'))
  })

  routes.patch('/:id', requireManage, async (c) => {
    const { id } = parseParams(c, productionTaskIdParamSchema)
    const input = await parseJson(c, updateProductionTaskSchema)
    const task = await productionTaskService.updateDetails(c.get('user'), id, input)

    return c.json(successResponse({ task }, 'Production task updated successfully'))
  })

  routes.patch('/:id/status', requireUpdate, async (c) => {
    const { id } = parseParams(c, productionTaskIdParamSchema)
    const input = await parseJson(c, updateProductionTaskStatusSchema)
    const task = await productionTaskService.updateStatus(c.get('user'), id, input)

    return c.json(successResponse({ task }, 'Production task status updated successfully'))
  })

  routes.post('/:id/activities', requireNotes, async (c) => {
    const { id } = parseParams(c, productionTaskIdParamSchema)
    const input = await parseJson(c, createProductionActivitySchema)
    const activity = await productionTaskService.addActivity(c.get('user'), id, input)

    return c.json(successResponse({ activity }, 'Production activity created successfully'), 201)
  })

  routes.get('/:id/history', requireRead, async (c) => {
    const { id } = parseParams(c, productionTaskIdParamSchema)
    const query = parseQuery(c, productionActivityListQuerySchema)
    const result = await productionTaskService.listHistory(c.get('user'), id, query)

    return c.json(successResponse(result, 'Production history retrieved successfully'))
  })

  routes.post('/:id/attachments', requireUpdate, uploadLimit, async (c) => {
    const { id } = parseParams(c, productionTaskIdParamSchema)
    const body = await c.req.parseBody()
    const file = body['file']

    if (!(file instanceof File)) {
      throw new ValidationError('A file field is required')
    }

    const attachment = await productionTaskService.addAttachment(
      c.get('user'),
      id,
      file,
    )

    return c.json(
      successResponse({ attachment }, 'Attachment uploaded successfully'),
      201,
    )
  })

  routes.get('/:id/attachments/:attachmentId', requireRead, async (c) => {
    const { id, attachmentId } = parseParams(c, productionTaskAttachmentParamSchema)
    const { attachment, stream } = await productionTaskService.getAttachment(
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

  routes.get('/:id', requireRead, async (c) => {
    const { id } = parseParams(c, productionTaskIdParamSchema)
    const task = await productionTaskService.getById(c.get('user'), id)

    return c.json(successResponse({ task }, 'Production task retrieved successfully'))
  })

  return routes
}

export function createEmployeeTaskRoutes({
  productionTaskService,
  sessionService,
}: ProductionTaskRouteDeps) {
  const routes = new Hono<AppEnv>()

  routes.use('*', createRequireAuth(sessionService))
  routes.use(
    '*',
    createRequirePermission(PERMISSIONS.PRODUCTION_TASKS_READ_ASSIGNED),
  )

  routes.get('/', async (c) => {
    const query = parseQuery(c, employeeTaskListQuerySchema)
    const result = await productionTaskService.listAssigned(c.get('user'), query)

    return c.json(successResponse(result, 'Production tasks retrieved successfully'))
  })

  routes.get('/:id', async (c) => {
    const { id } = parseParams(c, productionTaskIdParamSchema)
    const task = await productionTaskService.getById(c.get('user'), id)

    return c.json(successResponse({ task }, 'Production task retrieved successfully'))
  })

  return routes
}
