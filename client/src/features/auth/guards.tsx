import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useMeQuery } from '@/api/endpoints'
import { Alert } from '@/components/ui/Feedback'
import { PageSpinner } from '@/components/ui/Spinner'
import { errorMessage } from '@/lib/errors'

/** UI-side route protection only; the API enforces authorization on every request. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { data: user, isLoading, error } = useMeQuery()
  const location = useLocation()

  if (isLoading) return <PageSpinner />
  if (error) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <Alert tone="error">{errorMessage(error)}</Alert>
      </div>
    )
  }
  if (!user) {
    const redirect = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?redirect=${redirect}`} replace />
  }
  return children
}

/** Login and signup pages bounce signed-in users to the dashboard. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { data: user, isLoading } = useMeQuery()
  if (isLoading) return <PageSpinner />
  if (user) return <Navigate to="/dashboard" replace />
  return children
}
