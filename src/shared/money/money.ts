import { Prisma } from '../../generated/prisma/client.ts'
import { z } from 'zod'

export const Decimal = Prisma.Decimal
export type Decimal = Prisma.Decimal

const DECIMAL_PATTERN = /^-?\d{1,18}(?:\.\d{1,4})?$/

export const decimalStringSchema = z
  .string()
  .trim()
  .regex(DECIMAL_PATTERN, 'Must be a decimal string with up to 4 fractional digits')

export const positiveDecimalStringSchema = decimalStringSchema.refine(
  (value) => new Decimal(value).gt(0),
  'Must be greater than zero',
)

export const nonNegativeDecimalStringSchema = decimalStringSchema.refine(
  (value) => new Decimal(value).gte(0),
  'Must be zero or greater',
)

export function parseDecimal(value: string | number | Decimal): Decimal {
  return new Decimal(value)
}

export function decimalToApi(value: Decimal, scale = 4): string {
  return value.toFixed(scale)
}

export function moneyToApi(value: Decimal, currency: string): string {
  return roundCurrency(value, currency).toFixed(getCurrencyFractionDigits(currency))
}

const currencyFractionDigits = new Map<string, number>()

export function getCurrencyFractionDigits(currency: string): number {
  const cached = currencyFractionDigits.get(currency)

  if (cached !== undefined) {
    return cached
  }

  let digits = 2

  if (/^[A-Z]{3}$/.test(currency)) {
    try {
      digits =
        new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency,
        }).resolvedOptions().maximumFractionDigits ?? 2
    } catch {
      digits = 2
    }
  }

  currencyFractionDigits.set(currency, digits)
  return digits
}

export function roundCurrency(value: Decimal, currency: string): Decimal {
  return value.toDecimalPlaces(getCurrencyFractionDigits(currency), Decimal.ROUND_HALF_UP)
}
