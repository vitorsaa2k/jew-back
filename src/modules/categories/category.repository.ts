import type {
  CategoryRecord,
  CreateCategoryInput,
  UpdateCategoryInput,
} from './category.types.ts'

export interface CategoryRepository {
  findMany(includeInactive: boolean): Promise<CategoryRecord[]>
  findById(id: string, includeInactive: boolean): Promise<CategoryRecord | null>
  findBySlug(slug: string): Promise<CategoryRecord | null>
  findByName(name: string): Promise<CategoryRecord | null>
  countProducts(categoryId: string): Promise<number>
  create(data: CreateCategoryInput): Promise<CategoryRecord>
  update(id: string, data: UpdateCategoryInput): Promise<CategoryRecord>
  delete(id: string): Promise<void>
}
