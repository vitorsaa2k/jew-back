import type { Decimal } from '../../shared/money/money.ts'

export interface MaterialPurityRecord {
  id: string
  materialId: string
  code: string
  name: string
  factor: Decimal
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

export interface MaterialRecord {
  id: string
  code: string
  name: string
  isActive: boolean
  createdAt: Date
  updatedAt: Date
  purities: MaterialPurityRecord[]
}

export interface CreateMaterialInput {
  code: string
  name: string
}

export interface UpdateMaterialInput {
  name?: string
  isActive?: boolean
}

export interface CreateMaterialPurityInput {
  code: string
  name: string
  factor: string
}

export interface UpdateMaterialPurityInput {
  name?: string
  factor?: string
  isActive?: boolean
}

export interface MaterialPurityDto {
  id: string
  code: string
  name: string
  factor: string
  isActive: boolean
}

export interface MaterialDto {
  id: string
  code: string
  name: string
  isActive: boolean
  purities: MaterialPurityDto[]
  createdAt: Date
  updatedAt: Date
}
