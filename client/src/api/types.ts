/** Mirrors the API contracts documented in docs/api.md. */

export interface User {
  id: string
  email: string
  username: string
  /** ISO 4217 code used for display only; amounts are never converted. */
  currency: string
  emailVerifiedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface AuthResponse {
  user: User
  accessTokenExpiresIn: number
}

export type TransactionType = 'income' | 'expense'

export interface CategoryRef {
  id: string
  name: string
}

export interface Category extends CategoryRef {
  transactionCount: number
  createdAt: string
  updatedAt: string
}

export interface Transaction {
  id: string
  clientId: string
  type: TransactionType
  title: string
  /** Always positive, in minor units; the sign comes from `type`. */
  amountCents: number
  /** Calendar date, YYYY-MM-DD. */
  occurredOn: string
  note: string | null
  category: CategoryRef | null
  createdAt: string
  updatedAt: string
}

export interface TransactionInput {
  type: TransactionType
  title: string
  amountCents: number
  occurredOn: string
  categoryId: string | null
  note: string | null
}

export interface NewTransaction extends TransactionInput {
  clientId: string
}

/** Filters shared by the list and the CSV export. "none" = uncategorised. */
export interface TransactionFilters {
  from?: string
  to?: string
  type?: TransactionType
  categoryId?: string
  q?: string
}

export interface TransactionQuery extends TransactionFilters {
  sort?: 'occurredOn' | 'amount'
  order?: 'asc' | 'desc'
  page?: number
  limit?: number
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface Budget {
  id: string
  /** YYYY-MM */
  month: string
  category: CategoryRef
  limitCents: number
  spentCents: number
  /** Negative when over budget. */
  remainingCents: number
}

export interface CategoryBreakdown {
  /** null = uncategorised */
  categoryId: string | null
  name: string | null
  incomeCents: number
  expenseCents: number
}

export interface Summary {
  from: string
  to: string
  incomeCents: number
  expenseCents: number
  balanceCents: number
  transactionCount: number
  byCategory: CategoryBreakdown[]
}

export interface MonthlyPoint {
  month: string
  incomeCents: number
  expenseCents: number
}

/** Error body returned by every failing API call. */
export interface ApiErrorBody {
  statusCode: number
  error: string
  message: string | string[]
  requestId?: string
}
