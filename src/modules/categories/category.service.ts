import { ConflictError, NotFoundError } from '../../shared/errors/app-error.ts'
import { isUniqueConstraintError } from '../../shared/database/prisma-errors.ts'
import type { CategoryRepository } from './category.repository.ts'
import type { CreateCategoryBody, UpdateCategoryBody } from './category.schemas.ts'
import type { CategoryDto } from './category.types.ts'

export interface CategoryService {
  list(includeInactive: boolean): Promise<CategoryDto[]>
  getById(id: string, includeInactive: boolean): Promise<CategoryDto>
  create(input: CreateCategoryBody): Promise<CategoryDto>
  update(id: string, input: UpdateCategoryBody): Promise<CategoryDto>
  delete(id: string): Promise<void>
}

export interface CategoryServiceDeps {
  categories: CategoryRepository
}

export function createCategoryService({ categories }: CategoryServiceDeps): CategoryService {
  return {
    list(includeInactive) {
      return categories.findMany(includeInactive)
    },

    async getById(id, includeInactive) {
      const category = await categories.findById(id, includeInactive)

      if (!category) {
        throw new NotFoundError('Category not found')
      }

      return category
    },

    async create(input) {
      const [existingName, existingSlug] = await Promise.all([
        categories.findByName(input.name),
        categories.findBySlug(input.slug),
      ])

      if (existingName) {
        throw new ConflictError('Category name is already registered')
      }

      if (existingSlug) {
        throw new ConflictError('Category slug is already registered')
      }

      try {
        return await categories.create(input)
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new ConflictError('Category name or slug is already registered')
        }
        throw error
      }
    },

    async update(id, input) {
      const existing = await categories.findById(id, true)

      if (!existing) {
        throw new NotFoundError('Category not found')
      }

      if (input.name !== undefined && input.name !== existing.name) {
        const duplicate = await categories.findByName(input.name)

        if (duplicate) {
          throw new ConflictError('Category name is already registered')
        }
      }

      if (input.slug !== undefined && input.slug !== existing.slug) {
        const duplicate = await categories.findBySlug(input.slug)

        if (duplicate) {
          throw new ConflictError('Category slug is already registered')
        }
      }

      try {
        return await categories.update(id, input)
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new ConflictError('Category name or slug is already registered')
        }
        throw error
      }
    },

    async delete(id) {
      const existing = await categories.findById(id, true)

      if (!existing) {
        throw new NotFoundError('Category not found')
      }

      const productCount = await categories.countProducts(id)

      if (productCount > 0) {
        throw new ConflictError('Category cannot be deleted while products reference it')
      }

      await categories.delete(id)
    },
  }
}
