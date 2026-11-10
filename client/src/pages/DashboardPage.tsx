import { Link, useSearchParams } from 'react-router'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  useBudgetsQuery,
  useMonthlyQuery,
  useSummaryQuery,
  useTransactionsQuery,
} from '@/api/endpoints'
import type { MonthlyPoint } from '@/api/types'
import { PageHeader } from '@/components/layout/PageHeader'
import { buttonClass } from '@/components/ui/buttonClass'
import { Alert, EmptyState } from '@/components/ui/Feedback'
import { MonthPicker } from '@/components/ui/MonthPicker'
import { ProgressBar } from '@/components/ui/Progress'
import { Skeleton } from '@/components/ui/Spinner'
import { currentMonth, formatDate, formatMonth, isMonth, monthRange } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'
import { formatMoney, signedCents } from '@/lib/money'
import { useCurrency } from '@/lib/useCurrency'
import { usePageTitle } from '@/lib/usePageTitle'

const CHART_MONTHS = 6

/** Reads a design token (e.g. "--ok" = "86 196 160") as an SVG-safe colour. */
const token = (name: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v ? `rgb(${v.split(/\s+/).join(',')})` : 'currentColor'
}

export function DashboardPage() {
  usePageTitle('Dashboard')
  const currency = useCurrency()
  const [params, setParams] = useSearchParams()
  const month = isMonth(params.get('month')) ? (params.get('month') as string) : currentMonth()
  const range = monthRange(month)

  const summary = useSummaryQuery(range)
  const budgets = useBudgetsQuery(month)
  const monthly = useMonthlyQuery(CHART_MONTHS)
  const recent = useTransactionsQuery({ ...range, limit: 5, sort: 'occurredOn', order: 'desc' })

  const s = summary.data
  const spending = (s?.byCategory ?? []).filter((c) => c.expenseCents > 0)
  const maxSpend = Math.max(1, ...spending.map((c) => c.expenseCents))

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <PageHeader
        title="Dashboard"
        description={formatMonth(month)}
        actions={
          <MonthPicker value={month} onChange={(m) => setParams({ month: m }, { replace: true })} />
        }
      />

      {summary.error && <Alert tone="error">{errorMessage(summary.error)}</Alert>}

      <section aria-label="Month summary" className="grid gap-4 sm:grid-cols-3">
        <Tile label="Income" value={s && formatMoney(s.incomeCents, currency)} tone="text-ok" />
        <Tile label="Spent" value={s && formatMoney(s.expenseCents, currency)} tone="text-danger" />
        <Tile
          label="Balance"
          value={s && formatMoney(s.balanceCents, currency, { signed: true })}
          hint={s && `${s.transactionCount} transaction${s.transactionCount === 1 ? '' : 's'}`}
        />
      </section>

      {s && s.transactionCount === 0 && (
        <EmptyState
          title={`Nothing recorded in ${formatMonth(month)}`}
          action={
            <Link to="/transactions" className={buttonClass('primary')}>
              Add a transaction
            </Link>
          }
        >
          Income and expenses you record for this month appear here.
        </EmptyState>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="by-category" className="card space-y-4 p-5">
          <h2 id="by-category" className="font-semibold">
            Spending by category
          </h2>
          {summary.isLoading ? (
            <Skeleton className="h-32" />
          ) : spending.length === 0 ? (
            <p className="text-sm text-muted">No expenses this month.</p>
          ) : (
            <ul className="space-y-3">
              {spending.map((c) => (
                <li key={c.categoryId ?? 'none'} className="space-y-1">
                  <div className="flex justify-between gap-2 text-sm">
                    <span>{c.name ?? 'Uncategorised'}</span>
                    <span className="tabular text-muted">
                      {formatMoney(c.expenseCents, currency)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-raised" aria-hidden="true">
                    <div
                      className="h-2 rounded-full bg-danger/80"
                      style={{ width: `${(c.expenseCents / maxSpend) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="budgets-heading" className="card space-y-4 p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="budgets-heading" className="font-semibold">
              Budgets
            </h2>
            <Link
              to={`/budgets?month=${month}`}
              className="text-sm text-muted hover:text-fg hover:underline"
            >
              Manage
            </Link>
          </div>
          {budgets.isLoading ? (
            <Skeleton className="h-32" />
          ) : !budgets.data?.length ? (
            <p className="text-sm text-muted">
              No budgets for this month.{' '}
              <Link to={`/budgets?month=${month}`} className="text-accent underline">
                Set one
              </Link>
              .
            </p>
          ) : (
            <ul className="space-y-3">
              {[...budgets.data]
                .sort((a, b) => b.spentCents / b.limitCents - a.spentCents / a.limitCents)
                .map((b) => (
                  <li key={b.id} className="space-y-1">
                    <div className="flex justify-between gap-2 text-sm">
                      <span>{b.category.name}</span>
                      <span
                        className={`tabular ${b.remainingCents < 0 ? 'text-danger' : 'text-muted'}`}
                      >
                        {formatMoney(b.spentCents, currency)} /{' '}
                        {formatMoney(b.limitCents, currency)}
                      </span>
                    </div>
                    <ProgressBar
                      value={b.spentCents}
                      max={b.limitCents}
                      label={`${b.category.name} budget used`}
                    />
                  </li>
                ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="trend" className="card space-y-4 p-5">
        <h2 id="trend" className="font-semibold">
          Income and expenses, last {CHART_MONTHS} months
        </h2>
        {monthly.isLoading ? (
          <Skeleton className="h-64" />
        ) : monthly.error ? (
          <Alert tone="error">{errorMessage(monthly.error)}</Alert>
        ) : (
          <MonthlyChart data={monthly.data ?? []} currency={currency} />
        )}
      </section>

      <section aria-labelledby="recent" className="card space-y-3 p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="recent" className="font-semibold">
            Latest in {formatMonth(month)}
          </h2>
          <Link
            to={`/transactions?from=${range.from}&to=${range.to}`}
            className="text-sm text-muted hover:text-fg hover:underline"
          >
            See all
          </Link>
        </div>
        {recent.isLoading ? (
          <Skeleton className="h-24" />
        ) : !recent.data?.items.length ? (
          <p className="text-sm text-muted">No transactions this month.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {recent.data.items.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{t.title}</p>
                  <p className="text-xs text-muted">
                    {formatDate(t.occurredOn)} · {t.category?.name ?? 'Uncategorised'}
                  </p>
                </div>
                <span
                  className={`tabular whitespace-nowrap font-medium ${t.type === 'income' ? 'text-ok' : ''}`}
                >
                  {formatMoney(signedCents(t.type, t.amountCents), currency, { signed: true })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function Tile({
  label,
  value,
  tone = '',
  hint,
}: {
  label: string
  value?: string
  tone?: string
  hint?: string
}) {
  return (
    <div className="card p-5">
      <p className="text-sm text-muted">{label}</p>
      {value === undefined ? (
        <Skeleton className="mt-2 h-8 w-32" />
      ) : (
        <p className={`tabular mt-1 text-2xl font-semibold ${tone}`}>{value}</p>
      )}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}

function MonthlyChart({ data, currency }: { data: MonthlyPoint[]; currency: string }) {
  const rows = data.map((d) => ({
    month: formatMonth(d.month, { short: true }),
    Income: d.incomeCents / 100,
    Expenses: d.expenseCents / 100,
  }))
  const money = (v: number) => formatMoney(Math.round(v * 100), currency)

  return (
    <>
      <div className="h-64" data-testid="monthly-chart" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            accessibilityLayer={false}
            data={rows}
            margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={token('--border')} vertical={false} />
            <XAxis
              dataKey="month"
              tick={{ fill: token('--muted'), fontSize: 12 }}
              stroke={token('--border')}
            />
            <YAxis
              tick={{ fill: token('--muted'), fontSize: 12 }}
              stroke={token('--border')}
              width={72}
              tickFormatter={(v: number) =>
                new Intl.NumberFormat(undefined, {
                  notation: 'compact',
                  maximumFractionDigits: 1,
                }).format(v)
              }
            />
            <Tooltip
              formatter={(v) => money(Number(v))}
              contentStyle={{
                background: token('--surface'),
                border: `1px solid ${token('--border')}`,
                borderRadius: 8,
                color: token('--fg'),
              }}
              cursor={{ fill: token('--raised') }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Income" fill={token('--ok')} radius={[4, 4, 0, 0]} />
            <Bar dataKey="Expenses" fill={token('--danger')} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* The same numbers for screen readers. */}
      <table className="sr-only">
        <caption>Income and expenses per month</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Income</th>
            <th scope="col">Expenses</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.month}>
              <th scope="row">{formatMonth(d.month)}</th>
              <td>{formatMoney(d.incomeCents, currency)}</td>
              <td>{formatMoney(d.expenseCents, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
