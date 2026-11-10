import {
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
  createApi,
  fetchBaseQuery,
} from '@reduxjs/toolkit/query/react'

/**
 * Same-origin API: the session lives in HttpOnly cookies, so the client never
 * sees a token. Requests are relative to /api/v1 (proxied by Vite in
 * development and by nginx in containers).
 */
const rawBaseQuery = fetchBaseQuery({ baseUrl: '/api/v1', credentials: 'same-origin' })

/** Endpoints that must never trigger a refresh attempt. */
const NO_REFRESH = ['/auth/login', '/auth/signup', '/auth/refresh', '/auth/logout']

let refreshing: Promise<boolean> | null = null

/**
 * On 401, rotate the refresh token once (shared by concurrent requests) and
 * retry the original request. If refresh fails the session is over and the
 * error propagates; the auth query then reports "anonymous".
 */
export const baseQueryWithRefresh: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extra) => {
  let result = await rawBaseQuery(args, api, extra)
  const url = typeof args === 'string' ? args : args.url
  if (result.error?.status !== 401 || NO_REFRESH.some((p) => url.startsWith(p))) return result

  refreshing ??= Promise.resolve(
    rawBaseQuery({ url: '/auth/refresh', method: 'POST' }, api, extra),
  ).then((r) => !r.error)
  const ok = await refreshing.finally(() => {
    refreshing = null
  })

  if (ok) result = await rawBaseQuery(args, api, extra)
  return result
}

export const api = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithRefresh,
  tagTypes: ['Me', 'Categories', 'Transactions', 'Budgets', 'Reports'],
  endpoints: () => ({}),
})
