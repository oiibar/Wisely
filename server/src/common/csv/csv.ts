/**
 * Quotes a CSV field (RFC 4180) and neutralises spreadsheet formula
 * injection: a value starting with = + - @ or a control character is
 * prefixed with a single quote so spreadsheet apps treat it as text.
 * Plain numbers (e.g. the signed amount "-45.99") are not formulas and are
 * left untouched so they stay numeric in spreadsheets.
 */
export function csvField(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const csvLine = (fields: Array<string | number | null | undefined>) =>
  fields.map(csvField).join(',');
