import { Link, isRouteErrorResponse, useRouteError } from 'react-router'
import { buttonClass } from '@/components/ui/buttonClass'
import { usePageTitle } from '@/lib/usePageTitle'

function ErrorLayout({ code, title, body }: { code: string; title: string; body: string }) {
  usePageTitle(title)
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="font-mono text-6xl font-semibold text-muted">{code}</p>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="max-w-md text-sm text-muted">{body}</p>
      <Link to="/" className={buttonClass('primary')}>
        Back to the start
      </Link>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <ErrorLayout code="404" title="Page not found" body="This page does not exist or was moved." />
  )
}

/** Router error boundary: renders instead of a blank screen when a page throws. */
export function RouteErrorPage() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />
  if (import.meta.env.DEV) console.error(error)
  return (
    <ErrorLayout
      code="Oops"
      title="Something went wrong"
      body="An unexpected error occurred. Reload the page; your saved data is safe."
    />
  )
}
