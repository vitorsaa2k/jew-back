import { describe, expect, it } from 'vitest'
import {
  Decimal,
  decimalToApi,
  getCurrencyFractionDigits,
  parseDecimal,
  roundCurrency,
} from './money.ts'

describe('money helpers', () => {
  it('parses decimal strings without floating point loss', () => {
    expect(parseDecimal('0.5833').toString()).toBe('0.5833')
    expect(parseDecimal('123456789.1234').toString()).toBe('123456789.1234')
  })

  it('rounds BRL values half up to two decimals', () => {
    expect(roundCurrency(new Decimal('1.005'), 'BRL').toFixed(2)).toBe('1.01')
    expect(roundCurrency(new Decimal('1017.004'), 'BRL').toFixed(2)).toBe('1017.00')
    expect(roundCurrency(new Decimal('1017.005'), 'BRL').toFixed(2)).toBe('1017.01')
  })

  it('uses currency-specific fraction digits', () => {
    expect(getCurrencyFractionDigits('BRL')).toBe(2)
    expect(getCurrencyFractionDigits('USD')).toBe(2)
    expect(getCurrencyFractionDigits('JPY')).toBe(0)
    expect(getCurrencyFractionDigits('KWD')).toBe(3)
    expect(roundCurrency(new Decimal('100.5'), 'JPY').toFixed(0)).toBe('101')
  })

  it('serializes decimals at the requested scale', () => {
    expect(decimalToApi(new Decimal('0.75'), 4)).toBe('0.7500')
  })
})
