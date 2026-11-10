import { api } from './baseApi'
import type {
  AuthResponse,
  Budget,
  Category,
  MonthlyPoint,
  NewTransaction,
  Paginated,
  Summary,
  Transaction,
  TransactionFilters,
  TransactionInput,
  TransactionQuery,
  User,
} from './types'

type Tag = 'Categories' | 'Transactions' | 'Budgets' | 'Reports'

/**
 * Everything derived from transactions. Changing one transaction can move
 * category counts, budget spending and every report, so all are refetched.
 */
const MONEY_TAGS: Tag[] = ['Transactions', 'Categories', 'Budgets', 'Reports']

/** Invalidate only when the mutation succeeded. */
const onSuccess = (tags: Tag[]) => (_result: unknown, error: unknown) => (error ? [] : tags)

/** Drops empty filter values so they are not sent as e.g. `?q=`. */
export function cleanParams<T extends object>(params: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ) as Partial<T>
}

export const wiselyApi = api.injectEndpoints({
  endpoints: (build) => ({
    // ---- auth --------------------------------------------------------------
    me: build.query<User | null, void>({
      // A 401 here simply means "not logged in": map it to null, not an error.
      queryFn: async (_arg, _api, _extra, baseQuery) => {
        const res = await baseQuery('/users/me')
        if (res.error?.status === 401) return { data: null }
        if (res.error) return { error: res.error }
        return { data: res.data as User }
      },
      providesTags: ['Me'],
    }),
    login: build.mutation<AuthResponse, { email: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    signup: build.mutation<AuthResponse, { email: string; username: string; password: string }>({
      query: (body) => ({ url: '/auth/signup', method: 'POST', body }),
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),
    logoutAll: build.mutation<void, void>({
      query: () => ({ url: '/auth/logout-all', method: 'POST' }),
    }),
    verifyEmail: build.mutation<void, { token: string }>({
      query: (body) => ({ url: '/auth/verify-email', method: 'POST', body }),
      invalidatesTags: ['Me'],
    }),
    resendVerification: build.mutation<void, void>({
      query: () => ({ url: '/auth/verify-email/resend', method: 'POST' }),
    }),
    forgotPassword: build.mutation<{ message: string }, { email: string }>({
      query: (body) => ({ url: '/auth/password/forgot', method: 'POST', body }),
    }),
    resetPassword: build.mutation<void, { token: string; password: string }>({
      query: (body) => ({ url: '/auth/password/reset', method: 'POST', body }),
    }),

    // ---- account -----------------------------------------------------------
    updateProfile: build.mutation<User, { username?: string; currency?: string }>({
      query: (body) => ({ url: '/users/me', method: 'PATCH', body }),
      invalidatesTags: ['Me'],
    }),
    changePassword: build.mutation<void, { currentPassword: string; newPassword: string }>({
      query: (body) => ({ url: '/users/me/password', method: 'PUT', body }),
    }),
    deleteAccount: build.mutation<void, { password: string }>({
      query: (body) => ({ url: '/users/me', method: 'DELETE', body }),
    }),

    // ---- categories --------------------------------------------------------
    categories: build.query<Category[], void>({
      query: () => '/categories',
      providesTags: ['Categories'],
    }),
    createCategory: build.mutation<Category, { name: string }>({
      query: (body) => ({ url: '/categories', method: 'POST', body }),
      invalidatesTags: onSuccess(['Categories']),
    }),
    renameCategory: build.mutation<Category, { id: string; name: string }>({
      query: ({ id, name }) => ({ url: `/categories/${id}`, method: 'PATCH', body: { name } }),
      invalidatesTags: onSuccess(MONEY_TAGS),
    }),
    deleteCategory: build.mutation<void, string>({
      query: (id) => ({ url: `/categories/${id}`, method: 'DELETE' }),
      invalidatesTags: onSuccess(MONEY_TAGS),
    }),

    // ---- transactions ------------------------------------------------------
    transactions: build.query<Paginated<Transaction>, TransactionQuery>({
      query: (params) => ({ url: '/transactions', params: cleanParams(params) }),
      providesTags: ['Transactions'],
    }),
    createTransaction: build.mutation<Transaction, NewTransaction>({
      query: (body) => ({ url: '/transactions', method: 'POST', body }),
      invalidatesTags: onSuccess(MONEY_TAGS),
    }),
    updateTransaction: build.mutation<Transaction, { id: string } & Partial<TransactionInput>>({
      query: ({ id, ...body }) => ({ url: `/transactions/${id}`, method: 'PATCH', body }),
      invalidatesTags: onSuccess(MONEY_TAGS),
    }),
    deleteTransaction: build.mutation<void, string>({
      query: (id) => ({ url: `/transactions/${id}`, method: 'DELETE' }),
      invalidatesTags: onSuccess(MONEY_TAGS),
    }),

    // ---- budgets -----------------------------------------------------------
    budgets: build.query<Budget[], string>({
      query: (month) => ({ url: '/budgets', params: { month } }),
      providesTags: ['Budgets'],
    }),
    upsertBudget: build.mutation<Budget, { month: string; categoryId: string; limitCents: number }>(
      {
        query: (body) => ({ url: '/budgets', method: 'PUT', body }),
        invalidatesTags: onSuccess(['Budgets']),
      },
    ),
    deleteBudget: build.mutation<void, string>({
      query: (id) => ({ url: `/budgets/${id}`, method: 'DELETE' }),
      invalidatesTags: onSuccess(['Budgets']),
    }),

    // ---- reports -----------------------------------------------------------
    summary: build.query<Summary, { from: string; to: string }>({
      query: (params) => ({ url: '/reports/summary', params }),
      providesTags: ['Reports'],
    }),
    monthly: build.query<MonthlyPoint[], number>({
      query: (months) => ({ url: '/reports/monthly', params: { months } }),
      providesTags: ['Reports'],
    }),
  }),
})

export const {
  useMeQuery,
  useLoginMutation,
  useSignupMutation,
  useLogoutMutation,
  useLogoutAllMutation,
  useVerifyEmailMutation,
  useResendVerificationMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useDeleteAccountMutation,
  useCategoriesQuery,
  useCreateCategoryMutation,
  useRenameCategoryMutation,
  useDeleteCategoryMutation,
  useTransactionsQuery,
  useCreateTransactionMutation,
  useUpdateTransactionMutation,
  useDeleteTransactionMutation,
  useBudgetsQuery,
  useUpsertBudgetMutation,
  useDeleteBudgetMutation,
  useSummaryQuery,
  useMonthlyQuery,
} = wiselyApi

/** Export is a plain download link; the session cookie authenticates it. */
export function exportUrl(filters: TransactionFilters): string {
  const qs = new URLSearchParams(cleanParams(filters) as Record<string, string>).toString()
  return `/api/v1/transactions/export${qs ? `?${qs}` : ''}`
}
