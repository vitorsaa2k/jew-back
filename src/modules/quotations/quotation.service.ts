import { env } from '../../config/env.ts'
import { Decimal, roundCurrency } from '../../shared/money/money.ts'
import type { AuthenticatedUser } from '../../shared/types/hono.ts'
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error.ts'
import { hasPermission, PERMISSIONS } from '../../shared/auth/permissions.ts'
import type { CustomerRepository } from '../customers/customer.repository.ts'
import type { CustomerService } from '../customers/customer.service.ts'
import type { CustomRequestRepository } from '../custom-requests/custom-request.repository.ts'
import type { MaterialRepository } from '../materials/material.repository.ts'
import {
  noopNotificationPublisher,
  type NotificationPublisher,
} from '../notifications/notification.types.ts'
import { toQuotationDto } from './quotation.mapper.ts'
import type { QuotationRepository } from './quotation.repository.ts'
import type {
  CreateQuotationBody,
  QuotationListQuery,
  UpdateQuotationBody,
} from './quotation.schemas.ts'
import type {
  QuotationDto,
  QuotationListDto,
  QuotationRecord,
} from './quotation.types.ts'

export interface QuotationService {
  create(actor: AuthenticatedUser, input: CreateQuotationBody): Promise<QuotationDto>
  list(actor: AuthenticatedUser, query: QuotationListQuery): Promise<QuotationListDto>
  getById(actor: AuthenticatedUser, id: string): Promise<QuotationDto>
  update(actor: AuthenticatedUser, id: string, input: UpdateQuotationBody): Promise<QuotationDto>
  send(actor: AuthenticatedUser, id: string): Promise<QuotationDto>
  accept(actor: AuthenticatedUser, id: string): Promise<QuotationDto>
  reject(actor: AuthenticatedUser, id: string): Promise<QuotationDto>
  expireOverdue(): Promise<{ expired: number }>
}

export interface QuotationServiceDeps {
  quotations: QuotationRepository
  customRequests: CustomRequestRepository
  customers: CustomerRepository
  customerService: CustomerService
  materials: MaterialRepository
  notificationPublisher?: NotificationPublisher
  now?: () => Date
}

function isManager(actor: AuthenticatedUser): boolean {
  return hasPermission(actor.role, PERMISSIONS.QUOTATIONS_MANAGE)
}

function assertManager(actor: AuthenticatedUser): void {
  if (!isManager(actor)) {
    throw new ForbiddenError('You do not have permission to manage quotations')
  }
}

export function createQuotationService({
  quotations,
  customRequests,
  customers,
  customerService,
  materials,
  notificationPublisher = noopNotificationPublisher,
  now = () => new Date(),
}: QuotationServiceDeps): QuotationService {
  async function resolveOwnCustomer(actor: AuthenticatedUser) {
    return customerService.ensureForUser(actor)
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

  function computeFinalPrice(
    costs: {
      materialCost: string
      laborCost: string
      additionalCosts: string
      discount: string
      manualAdjustment: string
    },
    currency: string,
  ): Decimal {
    const subtotal = new Decimal(costs.materialCost)
      .plus(costs.laborCost)
      .plus(costs.additionalCosts)
    const finalPrice = roundCurrency(
      subtotal.minus(costs.discount).plus(costs.manualAdjustment),
      currency,
    )

    if (finalPrice.lte(0)) {
      throw new ValidationError('The final quotation price must be greater than zero')
    }

    return finalPrice
  }

  async function syncRequestExpired(customRequestId: string): Promise<void> {
    const active = await quotations.countActiveByCustomRequest(customRequestId)

    if (active > 0) {
      return
    }

    const request = await customRequests.findById(customRequestId)

    if (request?.status === 'QUOTED') {
      await customRequests.updateStatus(customRequestId, 'EXPIRED')
    }
  }

  async function expireOverdue(): Promise<{ expired: number }> {
    const { count, customRequestIds } = await quotations.expireOverdue(now())

    for (const customRequestId of customRequestIds) {
      await syncRequestExpired(customRequestId)
    }

    return { expired: count }
  }

  async function loadAuthorized(
    actor: AuthenticatedUser,
    id: string,
  ): Promise<QuotationRecord> {
    const quotation = await quotations.findById(id)

    if (!quotation) {
      throw new NotFoundError('Quotation not found')
    }

    if (isManager(actor)) {
      return quotation
    }

    const customer = await resolveOwnCustomer(actor)

    if (quotation.customerId !== customer.id) {
      throw new NotFoundError('Quotation not found')
    }

    return quotation
  }

  async function assertLinkedRequestCanChange(customRequestId: string): Promise<void> {
    const request = await customRequests.findById(customRequestId)

    if (!request) {
      throw new NotFoundError('Custom request not found')
    }

    if (
      request.status === 'ACCEPTED' ||
      request.status === 'REJECTED' ||
      request.status === 'EXPIRED'
    ) {
      throw new ConflictError('The linked custom request is already closed')
    }
  }

  return {
    async create(actor, input) {
      assertManager(actor)

      const linkedRequest = input.customRequestId
        ? await customRequests.findById(input.customRequestId)
        : null

      if (input.customRequestId && !linkedRequest) {
        throw new NotFoundError('Custom request not found')
      }

      if (linkedRequest) {
        if (
          linkedRequest.status === 'ACCEPTED' ||
          linkedRequest.status === 'REJECTED' ||
          linkedRequest.status === 'EXPIRED'
        ) {
          throw new ConflictError('The custom request is already closed')
        }

        if (input.customerId && input.customerId !== linkedRequest.customerId) {
          throw new ValidationError('Quotation customer does not match the custom request')
        }
      }

      const customerId = linkedRequest?.customerId ?? input.customerId

      if (!customerId) {
        throw new ValidationError('Either customerId or customRequestId is required')
      }

      const customer = await customers.findById(customerId)

      if (!customer) {
        throw new NotFoundError('Customer not found')
      }

      const jewelryType = input.jewelryType ?? linkedRequest?.jewelryType ?? null
      const description = input.description ?? linkedRequest?.description ?? null

      if (!jewelryType && !description) {
        throw new ValidationError('Provide jewelryType or description')
      }

      const materialId =
        input.materialId !== undefined
          ? input.materialId
          : (linkedRequest?.materialId ?? undefined)
      const purityId =
        input.purityId !== undefined ? input.purityId : (linkedRequest?.purityId ?? undefined)

      await validateMaterial(materialId, purityId)

      const weightGrams =
        input.weightGrams ??
        (linkedRequest?.approximateWeightGrams
          ? linkedRequest.approximateWeightGrams.toFixed(4)
          : undefined)

      const timestamp = now()

      if (input.expiresAt <= timestamp) {
        throw new ValidationError('expiresAt must be in the future')
      }

      const currency = input.currency ?? env.DEFAULT_CURRENCY
      const finalPrice = computeFinalPrice(
        {
          materialCost: input.materialCost,
          laborCost: input.laborCost,
          additionalCosts: input.additionalCosts,
          discount: input.discount,
          manualAdjustment: input.manualAdjustment,
        },
        currency,
      )

      const quotation = await quotations.create({
        customerId,
        customRequestId: linkedRequest?.id ?? null,
        jewelryType,
        description,
        customizationRequirements:
          input.customizationRequirements ??
          linkedRequest?.customizationRequirements ??
          null,
        materialId: materialId ?? null,
        purityId: purityId ?? null,
        weightGrams: weightGrams ?? null,
        currency,
        materialCost: input.materialCost,
        laborCost: input.laborCost,
        additionalCosts: input.additionalCosts,
        discount: input.discount,
        manualAdjustment: input.manualAdjustment,
        finalPrice: finalPrice.toFixed(4),
        estimatedDeliveryDays: input.estimatedDeliveryDays ?? null,
        expiresAt: input.expiresAt,
        notes: input.notes ?? null,
      })

      if (linkedRequest?.status === 'PENDING') {
        await customRequests.updateStatus(linkedRequest.id, 'UNDER_REVIEW')
      }

      const refreshed = await quotations.findById(quotation.id)

      return toQuotationDto(refreshed ?? quotation)
    },

    async list(actor, query) {
      await expireOverdue()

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

      const { items, total } = await quotations.findMany({
        skip,
        take: query.pageSize,
        customerId,
        customRequestId: query.customRequestId,
        status: query.status,
      })

      return {
        items: items.map(toQuotationDto),
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
        },
      }
    },

    async getById(actor, id) {
      await expireOverdue()

      return toQuotationDto(await loadAuthorized(actor, id))
    },

    async update(actor, id, input) {
      assertManager(actor)

      const quotation = await quotations.findById(id)

      if (!quotation) {
        throw new NotFoundError('Quotation not found')
      }

      if (quotation.status !== 'DRAFT') {
        throw new ConflictError('Only draft quotations can be updated')
      }

      const materialId =
        input.materialId !== undefined ? input.materialId : quotation.materialId
      const purityId = input.purityId !== undefined ? input.purityId : quotation.purityId

      await validateMaterial(materialId ?? undefined, purityId ?? undefined)

      const finalPrice = computeFinalPrice(
        {
          materialCost: input.materialCost ?? quotation.materialCost.toString(),
          laborCost: input.laborCost ?? quotation.laborCost.toString(),
          additionalCosts: input.additionalCosts ?? quotation.additionalCosts.toString(),
          discount: input.discount ?? quotation.discount.toString(),
          manualAdjustment: input.manualAdjustment ?? quotation.manualAdjustment.toString(),
        },
        quotation.currency,
      )
      const expiresAt = input.expiresAt ?? quotation.expiresAt

      if (expiresAt <= now()) {
        throw new ValidationError('expiresAt must be in the future')
      }

      const updated = await quotations.update(id, {
        ...input,
        materialId: materialId ?? null,
        purityId: purityId ?? null,
        finalPrice: finalPrice.toFixed(4),
        expiresAt,
      })

      return toQuotationDto(updated)
    },

    async send(actor, id) {
      assertManager(actor)

      const quotation = await quotations.findById(id)

      if (!quotation) {
        throw new NotFoundError('Quotation not found')
      }

      if (quotation.status !== 'DRAFT') {
        throw new ConflictError('Only draft quotations can be sent')
      }

      const timestamp = now()

      if (quotation.expiresAt <= timestamp) {
        await quotations.updateStatus(id, { status: 'EXPIRED' })
        throw new ConflictError('Quotation has expired')
      }

      if (quotation.customRequestId) {
        await assertLinkedRequestCanChange(quotation.customRequestId)
      }

      if (quotation.finalPrice.lte(0)) {
        throw new ConflictError('Quotation final price must be greater than zero')
      }

      const sent = await quotations.updateStatus(id, { status: 'SENT', sentAt: timestamp })

      if (quotation.customRequestId) {
        await customRequests.updateStatus(quotation.customRequestId, 'QUOTED')
      }

      const refreshed = await quotations.findById(id)

      await notificationPublisher.publish({
        type: 'NEW_QUOTATION',
        quotationId: refreshed?.id ?? id,
        customerId: quotation.customerId,
        description: quotation.jewelryType ?? quotation.description ?? 'Custom jewelry',
        finalPrice: quotation.finalPrice.toFixed(4),
        currency: quotation.currency,
        expiresAt: quotation.expiresAt,
      })

      return toQuotationDto(refreshed ?? sent)
    },

    async accept(actor, id) {
      const customer = await resolveOwnCustomer(actor)
      const quotation = await quotations.findById(id)

      if (!quotation || quotation.customerId !== customer.id) {
        throw new NotFoundError('Quotation not found')
      }

      if (quotation.status === 'EXPIRED') {
        throw new ConflictError('Quotation has expired')
      }

      if (quotation.status !== 'SENT') {
        throw new ConflictError('Only sent quotations can be accepted')
      }

      const timestamp = now()

      if (quotation.expiresAt <= timestamp) {
        await quotations.updateStatus(id, { status: 'EXPIRED' })

        if (quotation.customRequestId) {
          await syncRequestExpired(quotation.customRequestId)
        }

        throw new ConflictError('Quotation has expired')
      }

      if (quotation.customRequestId) {
        await assertLinkedRequestCanChange(quotation.customRequestId)
      }

      const accepted = await quotations.updateStatus(id, {
        status: 'ACCEPTED',
        acceptedAt: timestamp,
      })

      if (quotation.customRequestId) {
        await customRequests.updateStatus(quotation.customRequestId, 'ACCEPTED')
      }

      const refreshed = await quotations.findById(id)

      await notificationPublisher.publish({
        type: 'QUOTATION_ACCEPTED',
        quotationId: refreshed?.id ?? id,
        customerId: quotation.customerId,
        description: quotation.jewelryType ?? quotation.description ?? 'Custom jewelry',
        finalPrice: quotation.finalPrice.toFixed(4),
        currency: quotation.currency,
      })

      return toQuotationDto(refreshed ?? accepted)
    },

    async reject(actor, id) {
      const customer = await resolveOwnCustomer(actor)
      const quotation = await quotations.findById(id)

      if (!quotation || quotation.customerId !== customer.id) {
        throw new NotFoundError('Quotation not found')
      }

      if (quotation.status === 'EXPIRED') {
        throw new ConflictError('Quotation has expired')
      }

      if (quotation.status !== 'SENT') {
        throw new ConflictError('Only sent quotations can be rejected')
      }

      const timestamp = now()

      if (quotation.expiresAt <= timestamp) {
        await quotations.updateStatus(id, { status: 'EXPIRED' })

        if (quotation.customRequestId) {
          await syncRequestExpired(quotation.customRequestId)
        }

        throw new ConflictError('Quotation has expired')
      }

      const rejected = await quotations.updateStatus(id, {
        status: 'REJECTED',
        rejectedAt: timestamp,
      })

      if (quotation.customRequestId) {
        await customRequests.updateStatus(quotation.customRequestId, 'REJECTED')
      }

      const refreshed = await quotations.findById(id)

      return toQuotationDto(refreshed ?? rejected)
    },

    async expireOverdue() {
      return expireOverdue()
    },
  }
}
