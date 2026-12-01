import { ConflictError, NotFoundError } from '../../shared/errors/app-error.ts'
import { isUniqueConstraintError } from '../../shared/database/prisma-errors.ts'
import { toMaterialDto, toMaterialPurityDto } from './material.mapper.ts'
import type { MaterialRepository } from './material.repository.ts'
import type {
  CreateMaterialBody,
  CreateMaterialPurityBody,
  UpdateMaterialBody,
  UpdateMaterialPurityBody,
} from './material.schemas.ts'
import type { MaterialDto, MaterialPurityDto } from './material.types.ts'

export interface MaterialService {
  list(includeInactive: boolean): Promise<MaterialDto[]>
  getById(id: string, includeInactive: boolean): Promise<MaterialDto>
  create(input: CreateMaterialBody): Promise<MaterialDto>
  update(id: string, input: UpdateMaterialBody): Promise<MaterialDto>
  createPurity(materialId: string, input: CreateMaterialPurityBody): Promise<MaterialPurityDto>
  updatePurity(
    materialId: string,
    purityId: string,
    input: UpdateMaterialPurityBody,
  ): Promise<MaterialPurityDto>
}

export interface MaterialServiceDeps {
  materials: MaterialRepository
}

export function createMaterialService({ materials }: MaterialServiceDeps): MaterialService {
  return {
    async list(includeInactive) {
      const records = await materials.findMany(includeInactive)
      return records.map(toMaterialDto)
    },

    async getById(id, includeInactive) {
      const material = await materials.findById(id, includeInactive)

      if (!material) {
        throw new NotFoundError('Material not found')
      }

      return toMaterialDto(material)
    },

    async create(input) {
      const existing = await materials.findByCode(input.code)

      if (existing) {
        throw new ConflictError('Material code is already registered')
      }

      try {
        return toMaterialDto(await materials.create(input))
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new ConflictError('Material code is already registered')
        }
        throw error
      }
    },

    async update(id, input) {
      const existing = await materials.findById(id, true)

      if (!existing) {
        throw new NotFoundError('Material not found')
      }

      return toMaterialDto(await materials.update(id, input))
    },

    async createPurity(materialId, input) {
      const material = await materials.findById(materialId, true)

      if (!material) {
        throw new NotFoundError('Material not found')
      }

      const existing = await materials.findPurityByCode(materialId, input.code)

      if (existing) {
        throw new ConflictError('Purity code is already registered for this material')
      }

      try {
        return toMaterialPurityDto(await materials.createPurity(materialId, input))
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new ConflictError('Purity code is already registered for this material')
        }
        throw error
      }
    },

    async updatePurity(materialId, purityId, input) {
      const material = await materials.findById(materialId, true)

      if (!material) {
        throw new NotFoundError('Material not found')
      }

      const purity = await materials.findPurityById(materialId, purityId)

      if (!purity) {
        throw new NotFoundError('Material purity not found')
      }

      return toMaterialPurityDto(await materials.updatePurity(materialId, purityId, input))
    },
  }
}
