import type { PrismaClient } from '../../generated/prisma/client.ts'
import type { CategoryRepository } from './category.repository.ts'
import type {
  CategoryRecord,
  CreateCategoryInput,
  UpdateCategoryInput,
} from './category.types.ts'

function activeFilter(includeInactive: boolean) {
  return includeInactive ? {} : { isActive: true }
}

export function createCategoryRepository(db: PrismaClient): CategoryRepository {
  return {
    findMany(includeInactive) {
      return db.productCategory.findMany({
        where: activeFilter(includeInactive),
        orderBy: { name: 'asc' },
      })
    },

    findById(id, includeInactive) {
      return db.productCategory.findFirst({
        where: { id, ...activeFilter(includeInactive) },
      })
    },

    findBySlug(slug) {
      return db.productCategory.findUnique({ where: { slug } })
    },

    findByName(name) {
      return db.productCategory.findUnique({ where: { name } })
    },

    countProducts(categoryId) {
      return db.product.count({ where: { categoryId } })
    },

    create(data: CreateCategoryInput): Promise<CategoryRecord> {
      return db.productCategory.create({ data })
    },

    update(id: string, data: UpdateCategoryInput): Promise<CategoryRecord> {
      return db.productCategory.update({ where: { id }, data })
    },

    async delete(id) {
      await db.productCategory.delete({ where: { id } })
    },
  }
}
