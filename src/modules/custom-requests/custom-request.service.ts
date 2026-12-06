import type { CustomRequestStatus } from '../../generated/prisma/enums.ts'
import type { AuthenticatedUser } from '../../shared/types/hono.ts'
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error.ts'
import { hasPermission, PERMISSIONS } from '../../shared/auth/permissions.ts'
import type { StorageAdapter } from '../../shared/storage/storage.ts'
import type { CustomerService } from '../customers/customer.service.ts'
import type { MaterialRepository } from '../materials/material.repository.ts'
import { prepareImageUpload } from '../../shared/storage/image-upload.ts'
import { toAttachmentDto, toCustomRequestDto } from './custom-request.mapper.ts'
import type { CustomRequestRepository } from './custom-request.repository.ts'
import type {
  CreateCustomRequestBody,
  CustomRequestListQuery,
  UpdateCustomRequestStatusBody,
} from './custom-request.schemas.ts'
import type {
  CustomRequestAttachmentDto,
  CustomRequestAttachmentRecord,
  CustomRequestDto,
  CustomRequestListDto,
  CustomRequestRecord,
} from './custom-request.types.ts'

export interface CustomRequestService {
  create(actor: AuthenticatedUser, input: CreateCustomRequestBody): Promise<CustomRequestDto>
  list(actor: AuthenticatedUser, query: CustomRequestListQuery): Promise<CustomRequestListDto>
  getById(actor: AuthenticatedUser, id: string): Promise<CustomRequestDto>
  updateStatus(
    actor: AuthenticatedUser,
    id: string,
    input: UpdateCustomRequestStatusBody,
  ): Promise<CustomRequestDto>
  addAttachment(
    actor: AuthenticatedUser,
    id: string,
    file: File,
  ): Promise<CustomRequestAttachmentDto>
  getAttachment(
    actor: AuthenticatedUser,
    id: string,
    attachmentId: string,
  ): Promise<{ attachment: CustomRequestAttachmentRecord; stream: ReadableStream<Uint8Array> }>
}

export interface CustomRequestServiceDeps {
  customRequests: CustomRequestRepository
  customerService: CustomerService
  materials: MaterialRepository
  storage: StorageAdapter
}

function isManager(actor: AuthenticatedUser): boolean {
  return hasPermission(actor.role, PERMISSIONS.CUSTOM_REQUESTS_MANAGE)
}

function assertManager(actor: AuthenticatedUser): void {
  if (!isManager(actor)) {
    throw new ForbiddenError('You do not have permission to manage custom requests')
  }
}

export function createCustomRequestService({
  customRequests,
  customerService,
  materials,
  storage,
}: CustomRequestServiceDeps): CustomRequestService {
  async function resolveOwnCustomer(actor: AuthenticatedUser) {
    return customerService.ensureForUser(actor)
  }

  async function loadAuthorized(
    actor: AuthenticatedUser,
    id: string,
  ): Promise<CustomRequestRecord> {
    const request = await customRequests.findById(id)

    if (!request) {
      throw new NotFoundError('Custom request not found')
    }

    if (isManager(actor)) {
      return request
    }

    const customer = await resolveOwnCustomer(actor)

    if (request.customerId !== customer.id) {
      throw new NotFoundError('Custom request not found')
    }

    return request
  }

  async function validateMaterial(
    materialId: string | undefined,
    purityId: string | undefined,
  ): Promise<void> {
    if (!materialId) {
      if (purityId) {
        throw new ValidationError('A purity requires a material')
      }

      return
    }

    const material = await materials.findById(materialId, false)

    if (!material) {
      throw new NotFoundError('Material not found')
    }

    if (purityId) {
      const purity = await materials.findPurityById(materialId, purityId)

      if (!purity) {
        throw new ValidationError('Purity does not belong to the selected material')
      }
    }
  }

  return {
    async create(actor, input) {
      const customer = await resolveOwnCustomer(actor)

      await validateMaterial(input.materialId, input.purityId)

      const request = await customRequests.create({
        customerId: customer.id,
        jewelryType: input.jewelryType,
        materialId: input.materialId ?? null,
        purityId: input.purityId ?? null,
        approximateWeightGrams: input.approximateWeightGrams ?? null,
        size: input.size ?? null,
        description: input.description,
        customizationRequirements: input.customizationRequirements ?? null,
      })

      return toCustomRequestDto(request)
    },

    async list(actor, query) {
      const skip = (query.page - 1) * query.pageSize
      const manager = isManager(actor)
      let customerId = query.customerId

      if (!manager) {
        const customer = await resolveOwnCustomer(actor)

        if (customerId && customerId !== customer.id) {
          throw new ForbiddenError('You do not have access to this customer')
        }

        customerId = customer.id
      }

      const { items, total } = await customRequests.findMany({
        skip,
        take: query.pageSize,
        customerId,
        status: query.status,
      })

      return {
        items: items.map(toCustomRequestDto),
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
        },
      }
    },

    async getById(actor, id) {
      return toCustomRequestDto(await loadAuthorized(actor, id))
    },

    async updateStatus(actor, id, input) {
      assertManager(actor)

      const request = await customRequests.findById(id)

      if (!request) {
        throw new NotFoundError('Custom request not found')
      }

      if (request.status === input.status) {
        return toCustomRequestDto(request)
      }

      const allowed: Record<CustomRequestStatus, CustomRequestStatus[]> = {
        PENDING: ['UNDER_REVIEW', 'REJECTED'],
        UNDER_REVIEW: ['REJECTED'],
        QUOTED: [],
        ACCEPTED: [],
        REJECTED: [],
        EXPIRED: [],
      }

      if (!allowed[request.status].includes(input.status)) {
        throw new ConflictError(`Cannot change a ${request.status} request to ${input.status}`)
      }

      return toCustomRequestDto(await customRequests.updateStatus(id, input.status))
    },

    async addAttachment(actor, id, file) {
      const request = await loadAuthorized(actor, id)

      if (isManager(actor)) {
        throw new ForbiddenError('Only the customer can upload reference images')
      }

      if (request.status !== 'PENDING' && request.status !== 'UNDER_REVIEW') {
        throw new ConflictError('Attachments cannot be added to this request anymore')
      }

      const count = await customRequests.countAttachments(id)

      if (count >= 10) {
        throw new ConflictError('A custom request can have at most 10 attachments')
      }

      const prepared = await prepareImageUpload(file)
      const stored = await storage.put({
        data: prepared.data,
        extension: prepared.extension,
      })

      try {
        const attachment = await customRequests.addAttachment({
          customRequestId: id,
          storageKey: stored.key,
          originalName: prepared.originalName,
          mimeType: prepared.mimeType,
          sizeBytes: prepared.sizeBytes,
        })

        return toAttachmentDto(id, attachment)
      } catch (error) {
        await storage.delete(stored.key).catch(() => undefined)
        throw error
      }
    },

    async getAttachment(actor, id, attachmentId) {
      const request = await loadAuthorized(actor, id)
      const attachment = await customRequests.findAttachment(request.id, attachmentId)

      if (!attachment) {
        throw new NotFoundError('Attachment not found')
      }

      const stream = await storage.get(attachment.storageKey)

      if (!stream) {
        throw new NotFoundError('Attachment file not found')
      }

      return { attachment, stream }
    },
  }
}
