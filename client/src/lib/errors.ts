import type { FetchBaseQueryError } from '@reduxjs/toolkit/query'
import type { SerializedError } from '@reduxjs/toolkit'
import type { ApiErrorBody } from '@/api/types'

type AnyError = FetchBaseQueryError | SerializedError | undefined | unknown

const isFetchError = (e: unknown): e is FetchBaseQueryError =>
  typeof e === 'object' && e !== null && 'status' in e

export function errorStatus(error: AnyError): number | string | undefined {
  return isFetchError(error) ? error.status : undefined
}

/** One user-facing sentence for any failed request. */
export function errorMessage(
  error: AnyError,
  fallback = 'Something went wrong. Please try again.',
) {
  if (!isFetchError(error)) return fallback
  if (error.status === 'FETCH_ERROR') return "Can't reach the server. Check your connection."
  if (error.status === 'TIMEOUT_ERROR') return 'The server took too long to respond.'
  if (error.status === 429) return 'Too many attempts. Please wait a minute and try again.'
  const body = error.data as Partial<ApiErrorBody> | undefined
  const message = body?.message
  if (Array.isArray(message) && message.length) return capitalize(message[0])
  if (typeof message === 'string' && message) return capitalize(message)
  if (typeof error.status === 'number' && error.status >= 500) {
    return 'The server had a problem. Please try again.'
  }
  return fallback
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
