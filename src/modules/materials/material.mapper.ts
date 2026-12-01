import { decimalToApi } from '../../shared/money/money.ts'
import type { MaterialDto, MaterialPurityDto, MaterialRecord } from './material.types.ts'

export function toMaterialPurityDto(purity: MaterialRecord['purities'][number]): MaterialPurityDto {
  return {
    id: purity.id,
    code: purity.code,
    name: purity.name,
    factor: decimalToApi(purity.factor, 4),
    isActive: purity.isActive,
  }
}

export function toMaterialDto(material: MaterialRecord): MaterialDto {
  return {
    id: material.id,
    code: material.code,
    name: material.name,
    isActive: material.isActive,
    purities: material.purities.map(toMaterialPurityDto),
    createdAt: material.createdAt,
    updatedAt: material.updatedAt,
  }
}
