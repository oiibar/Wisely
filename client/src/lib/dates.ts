/**
 * Transactions carry a calendar date (YYYY-MM-DD) with no time zone, so all
 * helpers here work on local calendar parts and plain strings.
 */

const pad = (n: number) => String(n).padStart(2, '0')

/** Today in the user's local calendar. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export const currentMonth = (now = new Date()) => today(now).slice(0, 7)

/** Shifts a YYYY-MM month by a number of months. */
export function addMonths(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const index = y * 12 + (m - 1) + delta
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`
}

/** First and last day of a YYYY-MM month (both inclusive). */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  return { from: `${month}-01`, to: `${month}-${pad(lastDay)}` }
}

export const isMonth = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)

/** "2026-11" -> "November 2026" (or "Nov 26" with short). */
export function formatMonth(month: string, { short = false } = {}): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
    month: short ? 'short' : 'long',
    year: short ? '2-digit' : 'numeric',
  })
}

/** "2026-11-08" -> "Nov 8, 2026" without shifting by the time zone. */
export function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}
