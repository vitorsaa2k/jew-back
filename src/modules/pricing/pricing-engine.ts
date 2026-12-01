import {
  decimalToApi,
  getCurrencyFractionDigits,
  parseDecimal,
  roundCurrency,
} from '../../shared/money/money.ts'
import type { Decimal } from '../../shared/money/money.ts'
import { ValidationError } from '../../shared/errors/app-error.ts'
import type {
  FixedPricingBreakdown,
  MaterialPricingBreakdown,
  PricingFormulaInput,
} from './pricing.types.ts'

export function calculateMaterialPrice(input: PricingFormulaInput): MaterialPricingBreakdown {
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    throw new ValidationError('Quantity must be a positive integer')
  }

  const weight = parseDecimal(input.weightGrams)
  const rate = parseDecimal(input.referencePricePerGram)
  const purity = parseDecimal(input.purityFactor)
  const loss = parseDecimal(input.materialLossAllowance)
  const labor = parseDecimal(input.laborCost)
  const additional = parseDecimal(input.additionalCosts)
  const margin = parseDecimal(input.marginPercentage)
  const adjustment = parseDecimal(input.manualAdjustment)

  if (weight.lte(0)) {
    throw new ValidationError('Weight must be greater than zero')
  }

  if (rate.lte(0)) {
    throw new ValidationError('Reference price must be greater than zero')
  }

  if (purity.lte(0) || purity.gt(1)) {
    throw new ValidationError('Purity factor must be greater than zero and at most 1')
  }

  if (loss.lt(0) || loss.gt(1)) {
    throw new ValidationError('Material loss allowance must be between 0 and 1')
  }

  if (labor.lt(0) || additional.lt(0)) {
    throw new ValidationError('Costs cannot be negative')
  }

  if (margin.lt(0)) {
    throw new ValidationError('Margin percentage cannot be negative')
  }

  const metalCost = weight.times(rate).times(purity).times(loss.plus(1))
  const baseCost = metalCost.plus(labor).plus(additional)
  const unroundedUnitPrice = baseCost.times(margin.plus(1)).plus(adjustment)

  if (unroundedUnitPrice.lt(0)) {
    throw new ValidationError('Pricing calculation produced a negative price')
  }

  const unitPrice = roundCurrency(unroundedUnitPrice, input.currency)
  const totalPrice = roundCurrency(unitPrice.times(input.quantity), input.currency)

  return {
    priceSource: 'MATERIAL_BASED',
    currency: input.currency,
    quantity: input.quantity,
    weightGrams: decimalToApi(weight, 4),
    referencePricePerGram: decimalToApi(rate, 4),
    purityFactor: decimalToApi(purity, 4),
    materialLossAllowance: decimalToApi(loss, 4),
    metalCost: decimalToApi(metalCost, 4),
    laborCost: decimalToApi(labor, 4),
    additionalCosts: decimalToApi(additional, 4),
    baseCost: decimalToApi(baseCost, 4),
    marginPercentage: decimalToApi(margin, 4),
    manualAdjustment: decimalToApi(adjustment, 4),
    unroundedUnitPrice: decimalToApi(unroundedUnitPrice, 4),
    unitPrice: unitPrice.toFixed(getCurrencyFractionDigits(input.currency)),
    totalPrice: totalPrice.toFixed(getCurrencyFractionDigits(input.currency)),
    currencyFractionDigits: getCurrencyFractionDigits(input.currency),
    roundingMode: 'HALF_UP',
  }
}

export function calculateFixedPrice(input: {
  fixedPrice: Decimal | string | number
  currency: string
  quantity: number
}): FixedPricingBreakdown {
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    throw new ValidationError('Quantity must be a positive integer')
  }

  const fixedPrice = parseDecimal(input.fixedPrice)

  if (fixedPrice.lt(0)) {
    throw new ValidationError('Fixed price cannot be negative')
  }

  const unitPrice = roundCurrency(fixedPrice, input.currency)
  const totalPrice = roundCurrency(unitPrice.times(input.quantity), input.currency)

  return {
    priceSource: 'FIXED_PRICE',
    currency: input.currency,
    quantity: input.quantity,
    unroundedUnitPrice: decimalToApi(fixedPrice, 4),
    unitPrice: unitPrice.toFixed(getCurrencyFractionDigits(input.currency)),
    totalPrice: totalPrice.toFixed(getCurrencyFractionDigits(input.currency)),
    currencyFractionDigits: getCurrencyFractionDigits(input.currency),
    roundingMode: 'HALF_UP',
  }
}
