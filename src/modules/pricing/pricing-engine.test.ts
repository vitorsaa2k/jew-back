import { describe, expect, it } from 'vitest'
import { calculateFixedPrice, calculateMaterialPrice } from './pricing-engine.ts'

const baseInput = {
  weightGrams: '10',
  referencePricePerGram: '100',
  purityFactor: '0.75',
  materialLossAllowance: '0.05',
  laborCost: '50',
  additionalCosts: '10',
  marginPercentage: '0.2',
  manualAdjustment: '5',
  currency: 'BRL',
  quantity: 1,
}

describe('pricing engine', () => {
  it('calculates the documented gold example', () => {
    const result = calculateMaterialPrice(baseInput)

    expect(result.metalCost).toBe('787.5000')
    expect(result.baseCost).toBe('847.5000')
    expect(result.unroundedUnitPrice).toBe('1022.0000')
    expect(result.unitPrice).toBe('1022.00')
    expect(result.totalPrice).toBe('1022.00')
    expect(result.priceSource).toBe('MATERIAL_BASED')
  })

  it('calculates 24K gold at full purity', () => {
    const result = calculateMaterialPrice({
      ...baseInput,
      weightGrams: '5',
      referencePricePerGram: '400',
      purityFactor: '1.0000',
      materialLossAllowance: '0',
      laborCost: '0',
      additionalCosts: '0',
      marginPercentage: '0',
      manualAdjustment: '0',
    })

    expect(result.metalCost).toBe('2000.0000')
    expect(result.unitPrice).toBe('2000.00')
  })

  it('calculates 14K gold at the seeded factor', () => {
    const result = calculateMaterialPrice({
      ...baseInput,
      weightGrams: '10',
      referencePricePerGram: '400',
      purityFactor: '0.5833',
      materialLossAllowance: '0',
      laborCost: '0',
      additionalCosts: '0',
      marginPercentage: '0',
      manualAdjustment: '0',
    })

    expect(result.metalCost).toBe('2333.2000')
    expect(result.unitPrice).toBe('2333.20')
  })

  it('calculates sterling silver', () => {
    const result = calculateMaterialPrice({
      ...baseInput,
      weightGrams: '100',
      referencePricePerGram: '4.25',
      purityFactor: '0.9250',
      materialLossAllowance: '0.02',
      laborCost: '20',
      additionalCosts: '5',
      marginPercentage: '0.3',
      manualAdjustment: '-10',
    })

    expect(result.metalCost).toBe('400.9875')
    expect(result.baseCost).toBe('425.9875')
    expect(result.unroundedUnitPrice).toBe('543.7838')
    expect(result.unitPrice).toBe('543.78')
  })

  it('applies negative adjustments and quantity totals', () => {
    const result = calculateMaterialPrice({
      ...baseInput,
      manualAdjustment: '-22',
      quantity: 3,
    })

    expect(result.unitPrice).toBe('995.00')
    expect(result.totalPrice).toBe('2985.00')
  })

  it('rounds JPY to zero decimals', () => {
    const result = calculateMaterialPrice({
      ...baseInput,
      currency: 'JPY',
      purityFactor: '1',
      materialLossAllowance: '0',
      laborCost: '0.5',
      additionalCosts: '0',
      marginPercentage: '0',
      manualAdjustment: '0',
    })

    expect(result.unitPrice).toBe('1001')
    expect(result.currencyFractionDigits).toBe(0)
  })

  it('calculates fixed prices and totals', () => {
    const result = calculateFixedPrice({ fixedPrice: '199.9', currency: 'BRL', quantity: 2 })

    expect(result.priceSource).toBe('FIXED_PRICE')
    expect(result.unitPrice).toBe('199.90')
    expect(result.totalPrice).toBe('399.80')
  })

  it('rejects invalid weight', () => {
    expect(() => calculateMaterialPrice({ ...baseInput, weightGrams: '0' })).toThrow(
      'Weight must be greater than zero',
    )
  })

  it('rejects invalid purity factors', () => {
    expect(() => calculateMaterialPrice({ ...baseInput, purityFactor: '1.1' })).toThrow(
      'Purity factor',
    )
  })

  it('rejects negative resulting prices', () => {
    expect(() => calculateMaterialPrice({ ...baseInput, manualAdjustment: '-5000' })).toThrow(
      'negative price',
    )
  })
})
