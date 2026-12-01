import { describe, expect, it } from 'vitest'
import {
  isPrismaErrorCode,
  isRecordNotFoundError,
  isUniqueConstraintError,
} from './prisma-errors.ts'

describe('prisma error helpers', () => {
  it('detects unique constraint errors', () => {
    expect(isUniqueConstraintError({ code: 'P2002' })).toBe(true)
    expect(isUniqueConstraintError(new Error('P2002'))).toBe(false)
    expect(isUniqueConstraintError(null)).toBe(false)
    expect(isUniqueConstraintError(undefined)).toBe(false)
    expect(isUniqueConstraintError('P2002')).toBe(false)
  })

  it('detects record not found errors', () => {
    expect(isRecordNotFoundError({ code: 'P2025' })).toBe(true)
    expect(isRecordNotFoundError({ code: 'P2002' })).toBe(false)
    expect(isRecordNotFoundError({})).toBe(false)
  })

  it('matches arbitrary prisma codes', () => {
    expect(isPrismaErrorCode({ code: 'P2003' }, 'P2003')).toBe(true)
    expect(isPrismaErrorCode({ code: 'P2003' }, 'P2002')).toBe(false)
    expect(isPrismaErrorCode({ code: 2002 }, 'P2002')).toBe(false)
  })
})
