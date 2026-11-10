import type { Transaction, TransactionInput, TransactionType } from '@/api/types'
import { today } from '@/lib/dates'
import { centsToInput, parseAmount } from '@/lib/money'

/** Form state: everything is a string until it is validated. */
export interface TransactionFormValues {
  type: TransactionType
  title: string
  amount: string
  occurredOn: string
  /** '' = uncategorised */
  categoryId: string
  note: string
}

export type TransactionFormErrors = Partial<Record<keyof TransactionFormValues, string>>

export function emptyForm(date = today()): TransactionFormValues {
  return { type: 'expense', title: '', amount: '', occurredOn: date, categoryId: '', note: '' }
}

export function formFromTransaction(t: Transaction): TransactionFormValues {
  return {
    type: t.type,
    title: t.title,
    amount: centsToInput(t.amountCents),
    occurredOn: t.occurredOn,
    categoryId: t.category?.id ?? '',
    note: t.note ?? '',
  }
}

/** Mirrors the server rules (server/src/transactions/dto) so most errors never hit the API. */
export function validateTransaction(v: TransactionFormValues): TransactionFormErrors {
  const errors: TransactionFormErrors = {}
  const title = v.title.trim()
  if (!title) errors.title = 'Enter a title'
  else if (title.length > 100) errors.title = 'Title must not exceed 100 characters'

  const cents = parseAmount(v.amount)
  if (!v.amount.trim()) errors.amount = 'Enter an amount'
  else if (cents === null) errors.amount = 'Enter a positive amount, e.g. 12.50'
  else if (cents > 1_000_000_000) errors.amount = 'Amount is too large'

  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.occurredOn)) errors.occurredOn = 'Pick a date'
  else if (v.occurredOn < '1970-01-01' || v.occurredOn > '2100-12-31') {
    errors.occurredOn = 'Date must be between 1970 and 2100'
  }

  if (v.note.length > 500) errors.note = 'Note must not exceed 500 characters'
  return errors
}

/** Only call after validateTransaction returned no errors. */
export function toInput(v: TransactionFormValues): TransactionInput {
  return {
    type: v.type,
    title: v.title.trim(),
    amountCents: parseAmount(v.amount) as number,
    occurredOn: v.occurredOn,
    categoryId: v.categoryId || null,
    note: v.note.trim() || null,
  }
}
