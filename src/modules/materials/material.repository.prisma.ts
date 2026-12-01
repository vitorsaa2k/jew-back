import type { PrismaClient } from '../../generated/prisma/client.ts'
import type { MaterialRepository } from './material.repository.ts'
import type {
  CreateMaterialInput,
  CreateMaterialPurityInput,
  MaterialPurityRecord,
  MaterialRecord,
  UpdateMaterialInput,
  UpdateMaterialPurityInput,
} from './material.types.ts'

function activeFilter(includeInactive: boolean) {
  return includeInactive ? {} : { isActive: true }
}

export function createMaterialRepository(db: PrismaClient): MaterialRepository {
  async function findById(
    id: string,
    includeInactive: boolean,
  ): Promise<MaterialRecord | null> {
    return db.material.findFirst({
      where: { id, ...activeFilter(includeInactive) },
      include: {
        purities: {
          where: activeFilter(includeInactive),
          orderBy: { code: 'asc' },
        },
      },
    })
  }

  return {
    findMany(includeInactive) {
      return db.material.findMany({
        where: activeFilter(includeInactive),
        include: {
          purities: {
            where: activeFilter(includeInactive),
            orderBy: { code: 'asc' },
          },
        },
        orderBy: { code: 'asc' },
      })
    },

    findById,

    findByCode(code) {
      return db.material.findUnique({
        where: { code },
        include: {
          purities: { orderBy: { code: 'asc' } },
        },
      })
    },

    async create(data: CreateMaterialInput) {
      const material = await db.material.create({ data })
      return { ...material, purities: [] }
    },

    async update(id: string, data: UpdateMaterialInput) {
      await db.material.update({ where: { id }, data })
      const material = await findById(id, true)

      if (!material) {
        throw new Error(`Material ${id} not found after update`)
      }

      return material
    },

    findPurityById(materialId, purityId): Promise<MaterialPurityRecord | null> {
      return db.materialPurity.findFirst({
        where: { id: purityId, materialId },
      })
    },

    findPurityByCode(materialId, code): Promise<MaterialPurityRecord | null> {
      return db.materialPurity.findUnique({
        where: { materialId_code: { materialId, code } },
      })
    },

    createPurity(
      materialId: string,
      data: CreateMaterialPurityInput,
    ): Promise<MaterialPurityRecord> {
      return db.materialPurity.create({
        data: {
          materialId,
          code: data.code,
          name: data.name,
          factor: data.factor,
        },
      })
    },

    updatePurity(
      materialId: string,
      purityId: string,
      data: UpdateMaterialPurityInput,
    ): Promise<MaterialPurityRecord> {
      return db.materialPurity.update({
        where: { id: purityId, materialId },
        data,
      })
    },
  }
}
