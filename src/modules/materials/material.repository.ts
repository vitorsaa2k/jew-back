import type {
  CreateMaterialInput,
  CreateMaterialPurityInput,
  MaterialPurityRecord,
  MaterialRecord,
  UpdateMaterialInput,
  UpdateMaterialPurityInput,
} from './material.types.ts'

export interface MaterialRepository {
  findMany(includeInactive: boolean): Promise<MaterialRecord[]>
  findById(id: string, includeInactive: boolean): Promise<MaterialRecord | null>
  findByCode(code: string): Promise<MaterialRecord | null>
  create(data: CreateMaterialInput): Promise<MaterialRecord>
  update(id: string, data: UpdateMaterialInput): Promise<MaterialRecord>
  findPurityById(materialId: string, purityId: string): Promise<MaterialPurityRecord | null>
  findPurityByCode(materialId: string, code: string): Promise<MaterialPurityRecord | null>
  createPurity(materialId: string, data: CreateMaterialPurityInput): Promise<MaterialPurityRecord>
  updatePurity(
    materialId: string,
    purityId: string,
    data: UpdateMaterialPurityInput,
  ): Promise<MaterialPurityRecord>
}
