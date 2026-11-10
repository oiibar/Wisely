import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'react-toastify'
import {
  exportUrl,
  useCategoriesQuery,
  useDeleteTransactionMutation,
  useTransactionsQuery,
} from '@/api/endpoints'
import type { Transaction, TransactionFilters, TransactionQuery } from '@/api/types'
import { PAGE_SIZES, type PageSize, setPageSize } from '@/app/preferences'
import { useAppDispatch, useAppSelector } from '@/app/store'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { buttonClass } from '@/components/ui/buttonClass'
import { Dialog } from '@/components/ui/Dialog'
import { SelectField, TextField } from '@/components/ui/Field'
import { Alert, EmptyState } from '@/components/ui/Feedback'
import { Skeleton } from '@/components/ui/Spinner'
import { TransactionDialog } from '@/features/transactions/TransactionDialog'
import { formatDate } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'
import { formatMoney, signedCents } from '@/lib/money'
import { useCurrency } from '@/lib/useCurrency'
import { usePageTitle } from '@/lib/usePageTitle'

type Sort = NonNullable<TransactionQuery['sort']>
type Order = NonNullable<TransactionQuery['order']>

/** Filters live in the URL so a filtered view can be bookmarked and survives reloads. */
function useQueryState() {
  const [params, setParams] = useSearchParams()
  const filters: TransactionFilters = {
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    type: (['income', 'expense'] as const).find((t) => t === params.get('type')),
    categoryId: params.get('categoryId') ?? undefined,
    q: params.get('q') ?? undefined,
  }
  const sort: Sort = params.get('sort') === 'amount' ? 'amount' : 'occurredOn'
  const order: Order = params.get('order') === 'asc' ? 'asc' : 'desc'
  const page = Math.max(1, Number(params.get('page')) || 1)

  /** Any change other than the page itself goes back to page 1. */
  const update = (changes: Record<string, string | undefined>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(changes)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        if (!('page' in changes)) next.delete('page')
        return next
      },
      { replace: true },
    )
  return { filters, sort, order, page, update, hasFilters: Object.values(filters).some(Boolean) }
}

export function TransactionsPage() {
  usePageTitle('Transactions')
  const currency = useCurrency()
  const dispatch = useAppDispatch()
  const pageSize = useAppSelector((s) => s.preferences.pageSize)
  const { filters, sort, order, page, update, hasFilters } = useQueryState()
  const { data: categories = [] } = useCategoriesQuery()
  const { data, isLoading, isFetching, error, refetch } = useTransactionsQuery({
    ...filters,
    sort,
    order,
    page,
    limit: pageSize,
  })
  const [deleteTransaction, deleteState] = useDeleteTransactionMutation()

  const [editing, setEditing] = useState<Transaction | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<Transaction | null>(null)

  // Search is typed locally and pushed to the URL after a short pause.
  const [search, setSearch] = useState(filters.q ?? '')
  useEffect(() => {
    const id = setTimeout(() => {
      if ((filters.q ?? '') !== search.trim()) update({ q: search.trim() || undefined })
    }, 300)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  // A deleted last row can leave us past the final page.
  useEffect(() => {
    if (data && page > data.totalPages) update({ page: String(data.totalPages) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, page])

  const toggleSort = (field: Sort) =>
    update({
      sort: field,
      order: sort === field && order === 'desc' ? 'asc' : 'desc',
    })

  const openNew = () => {
    setEditing(null)
    setFormOpen(true)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <PageHeader
        title="Transactions"
        description={
          data ? `${data.total} matching transaction${data.total === 1 ? '' : 's'}` : ' '
        }
        actions={
          <>
            <a href={exportUrl(filters)} className={buttonClass('secondary')} download>
              Export CSV
            </a>
            <Button onClick={openNew}>Add transaction</Button>
          </>
        }
      />

      <section aria-label="Filters" className="card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <TextField
          label="Search"
          type="search"
          placeholder="Title or note"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <TextField
          label="From"
          type="date"
          value={filters.from ?? ''}
          max={filters.to}
          onChange={(e) => update({ from: e.target.value || undefined })}
        />
        <TextField
          label="To"
          type="date"
          value={filters.to ?? ''}
          min={filters.from}
          onChange={(e) => update({ to: e.target.value || undefined })}
        />
        <SelectField
          label="Type"
          value={filters.type ?? ''}
          onChange={(e) => update({ type: e.target.value || undefined })}
          options={[
            { value: '', label: 'All types' },
            { value: 'expense', label: 'Expenses' },
            { value: 'income', label: 'Income' },
          ]}
        />
        <SelectField
          label="Category"
          value={filters.categoryId ?? ''}
          onChange={(e) => update({ categoryId: e.target.value || undefined })}
          options={[
            { value: '', label: 'All categories' },
            { value: 'none', label: 'Uncategorised' },
            ...categories.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        {hasFilters && (
          <div className="sm:col-span-2 lg:col-span-5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('')
                update({
                  from: undefined,
                  to: undefined,
                  type: undefined,
                  categoryId: undefined,
                  q: undefined,
                })
              }}
            >
              Clear filters
            </Button>
          </div>
        )}
      </section>

      {error ? (
        <Alert
          tone="error"
          action={
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
          }
        >
          {errorMessage(error)}
        </Alert>
      ) : isLoading ? (
        <div className="card space-y-3 p-4" aria-busy="true" aria-label="Loading transactions">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : !data?.items.length ? (
        hasFilters ? (
          <EmptyState title="No transactions match these filters">
            Try a wider date range or clear the filters.
          </EmptyState>
        ) : (
          <EmptyState
            title="No transactions yet"
            action={<Button onClick={openNew}>Add your first one</Button>}
          >
            Record what you earn and spend to see where your money goes.
          </EmptyState>
        )
      ) : (
        <div className={`card overflow-x-auto ${isFetching ? 'opacity-70' : ''}`}>
          <table className="w-full text-sm">
            <caption className="sr-only">Transactions</caption>
            <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                <SortHeader
                  label="Date"
                  field="occurredOn"
                  sort={sort}
                  order={order}
                  onSort={toggleSort}
                />
                <th scope="col" className="px-4 py-3 font-medium">
                  Title
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">
                  Category
                </th>
                <SortHeader
                  label="Amount"
                  field="amount"
                  sort={sort}
                  order={order}
                  onSort={toggleSort}
                  align="right"
                />
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((t) => (
                <tr key={t.id} className="border-b border-border/60 last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 text-muted">
                    {formatDate(t.occurredOn)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{t.title}</div>
                    {t.note && <div className="line-clamp-1 text-xs text-muted">{t.note}</div>}
                    <div className="text-xs text-muted md:hidden">
                      {t.category?.name ?? 'Uncategorised'}
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">
                    {t.category?.name ?? <span className="text-muted">Uncategorised</span>}
                  </td>
                  <td
                    className={`tabular whitespace-nowrap px-4 py-3 text-right font-medium ${
                      t.type === 'income' ? 'text-ok' : ''
                    }`}
                  >
                    {formatMoney(signedCents(t.type, t.amountCents), currency, { signed: true })}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Edit ${t.title}`}
                      onClick={() => {
                        setEditing(t)
                        setFormOpen(true)
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${t.title}`}
                      onClick={() => setDeleting(t)}
                    >
                      Delete
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.total > 0 && (
        <nav
          aria-label="Pagination"
          className="flex flex-wrap items-center justify-between gap-4 text-sm"
        >
          <SelectField
            label="Rows per page"
            value={String(pageSize)}
            onChange={(e) => {
              dispatch(setPageSize(Number(e.target.value) as PageSize))
              update({ page: undefined })
            }}
            options={PAGE_SIZES.map((n) => ({ value: String(n), label: `${n} per page` }))}
            hideLabel
            className="w-36"
          />
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => update({ page: String(page - 1) })}
            >
              Previous
            </Button>
            <span className="text-muted" aria-live="polite">
              Page {data.page} of {data.totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= data.totalPages}
              onClick={() => update({ page: String(page + 1) })}
            >
              Next
            </Button>
          </div>
        </nav>
      )}

      <TransactionDialog open={formOpen} onClose={() => setFormOpen(false)} transaction={editing} />

      <Dialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete this transaction?"
        description={
          deleting &&
          `${deleting.title} · ${formatMoney(deleting.amountCents, currency)} on ${formatDate(deleting.occurredOn)}. This cannot be undone.`
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteState.isLoading}
              onClick={async () => {
                if (!deleting) return
                try {
                  await deleteTransaction(deleting.id).unwrap()
                  toast.success('Transaction deleted')
                  setDeleting(null)
                } catch (err) {
                  toast.error(errorMessage(err))
                }
              }}
            >
              Delete
            </Button>
          </>
        }
      />
    </div>
  )
}

function SortHeader({
  label,
  field,
  sort,
  order,
  onSort,
  align = 'left',
}: {
  label: string
  field: Sort
  sort: Sort
  order: Order
  onSort: (f: Sort) => void
  align?: 'left' | 'right'
}) {
  const active = sort === field
  return (
    <th
      scope="col"
      aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`px-4 py-3 font-medium ${align === 'right' ? 'text-right' : ''}`}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={`inline-flex items-center gap-1 uppercase tracking-wide hover:text-fg ${active ? 'text-fg' : ''}`}
      >
        {label}
        <span aria-hidden="true">{active ? (order === 'asc' ? '↑' : '↓') : '↕'}</span>
      </button>
    </th>
  )
}
