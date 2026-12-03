import { randomUUID } from 'node:crypto'
import { Decimal } from '../shared/money/money.ts'
import type { StorageAdapter, StoredObject } from '../shared/storage/storage.ts'
import type { CustomerRepository } from '../modules/customers/customer.repository.ts'
import type {
  CreateCustomerData,
  CustomerListParams,
  CustomerListResult,
  CustomerRecord,
  UpdateCustomerData,
} from '../modules/customers/customer.types.ts'
import type { CustomRequestRepository } from '../modules/custom-requests/custom-request.repository.ts'
import type {
  AddAttachmentData,
  CreateCustomRequestData,
  CustomRequestAttachmentRecord,
  CustomRequestListParams,
  CustomRequestListResult,
  CustomRequestRecord,
} from '../modules/custom-requests/custom-request.types.ts'
import type { QuotationRepository } from '../modules/quotations/quotation.repository.ts'
import type {
  CreateQuotationData,
  ExpireOverdueResult,
  QuotationListParams,
  QuotationListResult,
  QuotationRecord,
  UpdateQuotationData,
  UpdateQuotationStatusData,
} from '../modules/quotations/quotation.types.ts'
import type { InMemoryMaterialRepository } from './catalog-fakes.ts'

export class InMemoryCustomerRepository implements CustomerRepository {
  readonly records: CustomerRecord[] = []

  async findById(id: string): Promise<CustomerRecord | null> {
    return this.records.find((record) => record.id === id) ?? null
  }

  async findByUserId(userId: string): Promise<CustomerRecord | null> {
    return this.records.find((record) => record.userId === userId) ?? null
  }

  async findByEmail(email: string): Promise<CustomerRecord | null> {
    return this.records.find((record) => record.email === email) ?? null
  }

  async findMany({ skip, take, search }: CustomerListParams): Promise<CustomerListResult> {
    let items = [...this.records]

    if (search) {
      const needle = search.toLowerCase()
      items = items.filter(
        (record) =>
          record.name.toLowerCase().includes(needle) ||
          record.email.toLowerCase().includes(needle),
      )
    }

    items.sort((left, right) => left.name.localeCompare(right.name))

    return {
      items: items.slice(skip, skip + take),
      total: items.length,
    }
  }

  async create(data: CreateCustomerData): Promise<CustomerRecord> {
    const now = new Date()
    const customer: CustomerRecord = {
      id: randomUUID(),
      userId: data.userId ?? null,
      name: data.name,
      email: data.email,
      phone: data.phone ?? null,
      street: data.street ?? null,
      number: data.number ?? null,
      complement: data.complement ?? null,
      neighborhood: data.neighborhood ?? null,
      city: data.city ?? null,
      state: data.state ?? null,
      postalCode: data.postalCode ?? null,
      country: data.country ?? null,
      createdAt: now,
      updatedAt: now,
    }

    this.records.push(customer)
    return customer
  }

  async update(id: string, data: UpdateCustomerData): Promise<CustomerRecord> {
    const customer = this.records.find((record) => record.id === id)

    if (!customer) {
      throw new Error(`Customer ${id} not found`)
    }

    for (const key of Object.keys(data) as (keyof UpdateCustomerData)[]) {
      const value = data[key]

      if (value !== undefined) {
        ;(customer as unknown as Record<string, unknown>)[key] = value
      }
    }

    customer.updatedAt = new Date()
    return customer
  }

  async linkUser(id: string, userId: string): Promise<CustomerRecord> {
    return this.update(id, { userId })
  }
}

export class InMemoryCustomRequestRepository implements CustomRequestRepository {
  readonly records: CustomRequestRecord[] = []
  readonly attachments: CustomRequestAttachmentRecord[] = []

  constructor(
    private readonly customers: InMemoryCustomerRepository,
    private readonly materials: InMemoryMaterialRepository,
  ) {}

  async findById(id: string): Promise<CustomRequestRecord | null> {
    return this.records.find((record) => record.id === id) ?? null
  }

  async findMany(params: CustomRequestListParams): Promise<CustomRequestListResult> {
    let items = [...this.records]

    if (params.customerId) {
      items = items.filter((record) => record.customerId === params.customerId)
    }

    if (params.status) {
      items = items.filter((record) => record.status === params.status)
    }

    items.sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())

    return {
      items: items.slice(params.skip, params.skip + params.take),
      total: items.length,
    }
  }

  async create(data: CreateCustomRequestData): Promise<CustomRequestRecord> {
    const customer = await this.customers.findById(data.customerId)

    if (!customer) {
      throw new Error(`Customer ${data.customerId} not found`)
    }

    const material = data.materialId
      ? await this.materials.findById(data.materialId, true)
      : null
    const purity =
      data.materialId && data.purityId
        ? await this.materials.findPurityById(data.materialId, data.purityId)
        : null
    const now = new Date()
    const record: CustomRequestRecord = {
      id: randomUUID(),
      customerId: customer.id,
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
      },
      jewelryType: data.jewelryType,
      materialId: data.materialId ?? null,
      material: material
        ? { id: material.id, code: material.code, name: material.name }
        : null,
      purityId: data.purityId ?? null,
      purity: purity
        ? {
            id: purity.id,
            materialId: purity.materialId,
            code: purity.code,
            name: purity.name,
          }
        : null,
      approximateWeightGrams: data.approximateWeightGrams
        ? new Decimal(data.approximateWeightGrams)
        : null,
      size: data.size ?? null,
      description: data.description,
      customizationRequirements: data.customizationRequirements ?? null,
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
      attachments: [],
    }

    this.records.push(record)
    return record
  }

  async updateStatus(
    id: string,
    status: CustomRequestRecord['status'],
  ): Promise<CustomRequestRecord> {
    const record = this.records.find((item) => item.id === id)

    if (!record) {
      throw new Error(`Custom request ${id} not found`)
    }

    record.status = status
    record.updatedAt = new Date()
    return record
  }

  async addAttachment(data: AddAttachmentData): Promise<CustomRequestAttachmentRecord> {
    const record = this.records.find((item) => item.id === data.customRequestId)

    if (!record) {
      throw new Error(`Custom request ${data.customRequestId} not found`)
    }

    const attachment: CustomRequestAttachmentRecord = {
      id: randomUUID(),
      customRequestId: data.customRequestId,
      storageKey: data.storageKey,
      originalName: data.originalName,
      mimeType: data.mimeType,
      sizeBytes: data.sizeBytes,
      createdAt: new Date(),
    }

    this.attachments.push(attachment)
    record.attachments.push(attachment)
    return attachment
  }

  async findAttachment(
    customRequestId: string,
    attachmentId: string,
  ): Promise<CustomRequestAttachmentRecord | null> {
    return (
      this.attachments.find(
        (attachment) =>
          attachment.id === attachmentId && attachment.customRequestId === customRequestId,
      ) ?? null
    )
  }

  async countAttachments(customRequestId: string): Promise<number> {
    return this.attachments.filter(
      (attachment) => attachment.customRequestId === customRequestId,
    ).length
  }
}

export class InMemoryQuotationRepository implements QuotationRepository {
  readonly records: QuotationRecord[] = []

  constructor(
    private readonly customers: InMemoryCustomerRepository,
    private readonly customRequests: InMemoryCustomRequestRepository,
    private readonly materials: InMemoryMaterialRepository,
  ) {}

  private async hydrate(record: QuotationRecord): Promise<QuotationRecord> {
    if (record.customRequestId) {
      const linked = await this.customRequests.findById(record.customRequestId)
      record.customRequest = linked
        ? {
            id: linked.id,
            jewelryType: linked.jewelryType,
            status: linked.status,
          }
        : null
    }

    return record
  }

  async findById(id: string): Promise<QuotationRecord | null> {
    const record = this.records.find((item) => item.id === id)

    return record ? this.hydrate(record) : null
  }

  async findMany(params: QuotationListParams): Promise<QuotationListResult> {
    let items = [...this.records]

    if (params.customerId) {
      items = items.filter((record) => record.customerId === params.customerId)
    }

    if (params.customRequestId) {
      items = items.filter((record) => record.customRequestId === params.customRequestId)
    }

    if (params.status) {
      items = items.filter((record) => record.status === params.status)
    }

    items.sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())

    const page = items.slice(params.skip, params.skip + params.take)

    return {
      items: await Promise.all(page.map((record) => this.hydrate(record))),
      total: items.length,
    }
  }

  async create(data: CreateQuotationData): Promise<QuotationRecord> {
    const customer = await this.customers.findById(data.customerId)

    if (!customer) {
      throw new Error(`Customer ${data.customerId} not found`)
    }

    const linkedRequest = data.customRequestId
      ? await this.customRequests.findById(data.customRequestId)
      : null
    const material = data.materialId
      ? await this.materials.findById(data.materialId, true)
      : null
    const purity =
      data.materialId && data.purityId
        ? await this.materials.findPurityById(data.materialId, data.purityId)
        : null
    const now = new Date()
    const record: QuotationRecord = {
      id: randomUUID(),
      customerId: customer.id,
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
      },
      customRequestId: linkedRequest?.id ?? null,
      customRequest: linkedRequest
        ? {
            id: linkedRequest.id,
            jewelryType: linkedRequest.jewelryType,
            status: linkedRequest.status,
          }
        : null,
      status: 'DRAFT',
      jewelryType: data.jewelryType ?? null,
      description: data.description ?? null,
      customizationRequirements: data.customizationRequirements ?? null,
      materialId: data.materialId ?? null,
      material: material
        ? { id: material.id, code: material.code, name: material.name }
        : null,
      purityId: data.purityId ?? null,
      purity: purity
        ? {
            id: purity.id,
            materialId: purity.materialId,
            code: purity.code,
            name: purity.name,
          }
        : null,
      weightGrams: data.weightGrams ? new Decimal(data.weightGrams) : null,
      currency: data.currency,
      materialCost: new Decimal(data.materialCost),
      laborCost: new Decimal(data.laborCost),
      additionalCosts: new Decimal(data.additionalCosts),
      discount: new Decimal(data.discount),
      manualAdjustment: new Decimal(data.manualAdjustment),
      finalPrice: new Decimal(data.finalPrice),
      estimatedDeliveryDays: data.estimatedDeliveryDays ?? null,
      expiresAt: data.expiresAt,
      notes: data.notes ?? null,
      sentAt: null,
      acceptedAt: null,
      rejectedAt: null,
      createdAt: now,
      updatedAt: now,
    }

    this.records.push(record)
    return record
  }

  async update(id: string, data: UpdateQuotationData): Promise<QuotationRecord> {
    const record = this.records.find((item) => item.id === id)

    if (!record) {
      throw new Error(`Quotation ${id} not found`)
    }

    for (const key of Object.keys(data) as (keyof UpdateQuotationData)[]) {
      const value = data[key]

      if (value === undefined) {
        continue
      }

      if (
        key === 'materialCost' ||
        key === 'laborCost' ||
        key === 'additionalCosts' ||
        key === 'discount' ||
        key === 'manualAdjustment' ||
        key === 'finalPrice'
      ) {
        record[key] = new Decimal(value as string)
      } else if (key === 'weightGrams') {
        record.weightGrams = value ? new Decimal(value as string) : null
      } else {
        ;(record as unknown as Record<string, unknown>)[key] = value
      }
    }

    if (data.materialId !== undefined || data.purityId !== undefined) {
      const material = record.materialId
        ? await this.materials.findById(record.materialId, true)
        : null
      const purity =
        record.materialId && record.purityId
          ? await this.materials.findPurityById(record.materialId, record.purityId)
          : null

      record.material = material
        ? { id: material.id, code: material.code, name: material.name }
        : null
      record.purity = purity
        ? {
            id: purity.id,
            materialId: purity.materialId,
            code: purity.code,
            name: purity.name,
          }
        : null
    }

    record.updatedAt = new Date()
    return record
  }

  async updateStatus(
    id: string,
    data: UpdateQuotationStatusData,
  ): Promise<QuotationRecord> {
    const record = this.records.find((item) => item.id === id)

    if (!record) {
      throw new Error(`Quotation ${id} not found`)
    }

    record.status = data.status

    if (data.sentAt) {
      record.sentAt = data.sentAt
    }

    if (data.acceptedAt) {
      record.acceptedAt = data.acceptedAt
    }

    if (data.rejectedAt) {
      record.rejectedAt = data.rejectedAt
    }

    record.updatedAt = new Date()
    return record
  }

  async countActiveByCustomRequest(
    customRequestId: string,
    excludeId?: string,
  ): Promise<number> {
    return this.records.filter(
      (record) =>
        record.customRequestId === customRequestId &&
        (record.status === 'DRAFT' || record.status === 'SENT') &&
        record.id !== excludeId,
    ).length
  }

  async expireOverdue(now: Date): Promise<ExpireOverdueResult> {
    const overdue = this.records.filter(
      (record) => record.status === 'SENT' && record.expiresAt <= now,
    )

    for (const record of overdue) {
      record.status = 'EXPIRED'
      record.updatedAt = new Date()
    }

    return {
      count: overdue.length,
      customRequestIds: [
        ...new Set(
          overdue
            .map((record) => record.customRequestId)
            .filter((id): id is string => id !== null),
        ),
      ],
    }
  }
}

export class InMemoryStorageAdapter implements StorageAdapter {
  readonly objects = new Map<string, Buffer>()

  async put(input: { data: Buffer; extension: string }): Promise<StoredObject> {
    const key = `${randomUUID()}.${input.extension}`
    this.objects.set(key, Buffer.from(input.data))
    return { key, sizeBytes: input.data.length }
  }

  async get(key: string): Promise<ReadableStream<Uint8Array> | null> {
    const data = this.objects.get(key)

    if (!data) {
      return null
    }

    return new Blob([new Uint8Array(data)]).stream()
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key)
  }
}
