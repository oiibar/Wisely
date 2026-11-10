/**
 * Money is integer minor units (cents) end to end. Parsing and formatting
 * work on strings so no floating-point rounding ever touches an amount.
 */

const formatters = new Map<string, Intl.NumberFormat>()

function formatter(currency: string, signDisplay: 'auto' | 'always' | 'exceptZero') {
  const key = `${currency}:${signDisplay}`
  let f = formatters.get(key)
  if (!f) {
    try {
      f = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        signDisplay,
      })
    } catch {
      // Unknown code: fall back to a plain number rather than crashing the page.
      f = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, signDisplay })
    }
    formatters.set(key, f)
  }
  return f
}

/** 123456 -> "$1,234.56" (locale-aware). Cents up to 1e9 are exact as doubles. */
export function formatMoney(
  cents: number,
  currency = 'USD',
  { signed = false }: { signed?: boolean } = {},
): string {
  return formatter(currency, signed ? 'exceptZero' : 'auto').format(cents / 100)
}

/** Amount of a transaction with the sign implied by its type. */
export const signedCents = (type: 'income' | 'expense', amountCents: number) =>
  type === 'expense' ? -amountCents : amountCents

/**
 * Parses user input such as "12", "12.5", "1,234.56" or "12,50" into cents.
 * Returns null for anything that is not a positive amount with at most two
 * decimals.
 */
export function parseAmount(input: string): number | null {
  let s = input.trim().replace(/[\s\u00a0']/g, '')
  if (!s) return null
  // A single comma followed by 1-2 digits at the end is a decimal comma.
  if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.')
  else s = s.replace(/,(?=\d{3}(\D|$))/g, '')
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s)
  if (!m) return null
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null
}

/** Cents -> editable string without grouping, e.g. 123450 -> "1234.50". */
export function centsToInput(cents: number): string {
  return `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
}
