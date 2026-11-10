/** Formats integer minor units as a fixed two-decimal string (no float maths). */
export function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Postgres SUM/COUNT come back as strings (bigint/numeric); null when no rows match. */
export const toInt = (value: string | number | null | undefined) =>
  value === null || value === undefined ? 0 : Number(value);

/** First day of a YYYY-MM month as an ISO date string. */
export const monthStart = (month: string) => `${month}-01`;

/** First day of the month after a YYYY-MM month (exclusive upper bound). */
export function nextMonthStart(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const year = m === 12 ? y + 1 : y;
  const next = m === 12 ? 1 : m + 1;
  return `${year}-${String(next).padStart(2, '0')}-01`;
}

/** Current month (UTC) as YYYY-MM. */
export const currentMonth = (now = new Date()) => now.toISOString().slice(0, 7);
