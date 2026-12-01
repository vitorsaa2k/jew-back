export interface CategoryRecord {
  id: string
  name: string
  slug: string
  description: string | null
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

export interface CreateCategoryInput {
  name: string
  slug: string
  description?: string
}

export interface UpdateCategoryInput {
  name?: string
  slug?: string
  description?: string | null
  isActive?: boolean
}

export type CategoryDto = CategoryRecord
