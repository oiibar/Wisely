import type { ReactNode } from 'react'

export function Alert({
  tone = 'info',
  children,
  action,
}: {
  tone?: 'info' | 'error' | 'success' | 'warn'
  children: ReactNode
  action?: ReactNode
}) {
  const styles = {
    info: 'border-border bg-raised text-fg',
    error: 'border-danger/50 bg-danger/10 text-fg',
    success: 'border-ok/50 bg-ok/10 text-fg',
    warn: 'border-warn/50 bg-warn/10 text-fg',
  }[tone]
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${styles}`}
    >
      <div>{children}</div>
      {action}
    </div>
  )
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <h2 className="text-base font-semibold">{title}</h2>
      {children && <div className="max-w-sm text-sm text-muted">{children}</div>}
      {action}
    </div>
  )
}
