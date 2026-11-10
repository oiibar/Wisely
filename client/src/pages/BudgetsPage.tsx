import { type FormEvent, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'react-toastify'
import {
  useBudgetsQuery,
  useCategoriesQuery,
  useDeleteBudgetMutation,
  useUpsertBudgetMutation,
} from '@/api/endpoints'
import type { Budget } from '@/api/types'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { buttonClass } from '@/components/ui/buttonClass'
import { SelectField, TextField } from '@/components/ui/Field'
import { Alert, EmptyState } from '@/components/ui/Feedback'
import { MonthPicker } from '@/components/ui/MonthPicker'
import { ProgressBar } from '@/components/ui/Progress'
import { Skeleton } from '@/components/ui/Spinner'
import { addMonths, currentMonth, formatMonth, isMonth, monthRange } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'
import { centsToInput, formatMoney, parseAmount } from '@/lib/money'
import { useCurrency } from '@/lib/useCurrency'
import { usePageTitle } from '@/lib/usePageTitle'

const limitError = (input: string) => {
  if (!input.trim()) return 'Enter a limit'
  const cents = parseAmount(input)
  if (cents === null) return 'Enter a positive amount, e.g. 400'
  if (cents > 1_000_000_000) return 'Limit is too large'
  return undefined
}

export function BudgetsPage() {
  usePageTitle('Budgets')
  const currency = useCurrency()
  const [params, setParams] = useSearchParams()
  const month = isMonth(params.get('month')) ? (params.get('month') as string) : currentMonth()
  const setMonth = (m: string) => setParams({ month: m }, { replace: true })

  const { data: budgets, isLoading, error, refetch } = useBudgetsQuery(month)
  const { data: categories = [] } = useCategoriesQuery()
  const previousMonth = addMonths(month, -1)
  const { data: previous = [] } = useBudgetsQuery(previousMonth, {
    skip: !budgets || budgets.length > 0,
  })
  const [upsert, upsertState] = useUpsertBudgetMutation()

  const [categoryId, setCategoryId] = useState('')
  const [limit, setLimit] = useState('')
  const [touched, setTouched] = useState(false)

  const budgeted = new Set(budgets?.map((b) => b.category.id))
  const available = categories.filter((c) => !budgeted.has(c.id))
  const selected = available.some((c) => c.id === categoryId)
    ? categoryId
    : (available[0]?.id ?? '')

  const total = (budgets ?? []).reduce(
    (acc, b) => ({ limit: acc.limit + b.limitCents, spent: acc.spent + b.spentCents }),
    { limit: 0, spent: 0 },
  )

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (!selected || limitError(limit)) return
    try {
      await upsert({
        month,
        categoryId: selected,
        limitCents: parseAmount(limit) as number,
      }).unwrap()
      toast.success('Budget saved')
      setLimit('')
      setTouched(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  async function copyPrevious() {
    try {
      await Promise.all(
        previous.map((b) =>
          upsert({ month, categoryId: b.category.id, limitCents: b.limitCents }).unwrap(),
        ),
      )
      toast.success(`Copied ${previous.length} budget${previous.length === 1 ? '' : 's'}`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <PageHeader
        title="Budgets"
        description={`Monthly spending limits per category for ${formatMonth(month)}.`}
        actions={<MonthPicker value={month} onChange={setMonth} />}
      />

      {budgets && budgets.length > 0 && (
        <section aria-label="Month total" className="card space-y-2 p-4">
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <span className="font-medium">All budgets</span>
            <span className="tabular text-muted">
              {formatMoney(total.spent, currency)} of {formatMoney(total.limit, currency)}
            </span>
          </div>
          <ProgressBar value={total.spent} max={total.limit} label="Total budget used" />
        </section>
      )}

      {categories.length === 0 ? null : available.length > 0 ? (
        <form
          onSubmit={onAdd}
          noValidate
          className="card grid items-start gap-3 p-4 sm:grid-cols-[1fr_1fr_auto]"
        >
          <SelectField
            label="Category"
            value={selected}
            onChange={(e) => setCategoryId(e.target.value)}
            options={available.map((c) => ({ value: c.id, label: c.name }))}
          />
          <TextField
            label="Monthly limit"
            inputMode="decimal"
            placeholder="0.00"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            error={touched ? limitError(limit) : undefined}
            autoComplete="off"
          />
          <Button type="submit" className="sm:mt-7" loading={upsertState.isLoading}>
            Set budget
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted">Every category has a budget for this month.</p>
      )}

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
        <div className="card space-y-3 p-4" aria-busy="true" aria-label="Loading budgets">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : categories.length === 0 ? (
        <EmptyState
          title="Create a category first"
          action={
            <Link to="/categories" className={buttonClass('primary')}>
              Go to categories
            </Link>
          }
        >
          Budgets are set per category, for example Groceries or Eating out.
        </EmptyState>
      ) : !budgets?.length ? (
        <EmptyState
          title={`No budgets for ${formatMonth(month)}`}
          action={
            previous.length > 0 && (
              <Button variant="secondary" loading={upsertState.isLoading} onClick={copyPrevious}>
                Copy {previous.length} from {formatMonth(previousMonth)}
              </Button>
            )
          }
        >
          Set a limit for a category above and Wisely tracks your spending against it.
        </EmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Budgets">
          {budgets.map((b) => (
            <BudgetRow key={b.id} budget={b} month={month} currency={currency} />
          ))}
        </ul>
      )}
    </div>
  )
}

function BudgetRow({
  budget,
  month,
  currency,
}: {
  budget: Budget
  month: string
  currency: string
}) {
  const [upsert, upsertState] = useUpsertBudgetMutation()
  const [remove, removeState] = useDeleteBudgetMutation()
  const [editing, setEditing] = useState(false)
  const [limit, setLimit] = useState(centsToInput(budget.limitCents))
  const over = budget.remainingCents < 0
  const { from, to } = monthRange(month)
  const error = limitError(limit)

  return (
    <li className="card space-y-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link
          to={`/transactions?categoryId=${budget.category.id}&type=expense&from=${from}&to=${to}`}
          className="font-medium hover:underline"
        >
          {budget.category.name}
        </Link>
        <span className="tabular text-sm text-muted">
          {formatMoney(budget.spentCents, currency)} of {formatMoney(budget.limitCents, currency)}
        </span>
      </div>
      <ProgressBar
        value={budget.spentCents}
        max={budget.limitCents}
        label={`${budget.category.name} budget used`}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`text-sm ${over ? 'font-medium text-danger' : 'text-muted'}`}>
          {over
            ? `${formatMoney(-budget.remainingCents, currency)} over budget`
            : `${formatMoney(budget.remainingCents, currency)} left`}
        </p>
        {editing ? (
          <form
            noValidate
            className="flex flex-wrap items-start gap-2"
            onSubmit={async (e) => {
              e.preventDefault()
              if (error) return
              try {
                await upsert({
                  month,
                  categoryId: budget.category.id,
                  limitCents: parseAmount(limit) as number,
                }).unwrap()
                toast.success('Budget updated')
                setEditing(false)
              } catch (err) {
                toast.error(errorMessage(err))
              }
            }}
          >
            <TextField
              label={`New limit for ${budget.category.name}`}
              inputMode="decimal"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              error={error}
              className="w-32"
            />
            <div className="mt-7 flex gap-2">
              <Button type="submit" size="sm" loading={upsertState.isLoading}>
                Save
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Change limit for ${budget.category.name}`}
              onClick={() => {
                setLimit(centsToInput(budget.limitCents))
                setEditing(true)
              }}
            >
              Change limit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Remove budget for ${budget.category.name}`}
              loading={removeState.isLoading}
              onClick={async () => {
                try {
                  await remove(budget.id).unwrap()
                  toast.success('Budget removed')
                } catch (err) {
                  toast.error(errorMessage(err))
                }
              }}
            >
              Remove
            </Button>
          </div>
        )}
      </div>
    </li>
  )
}
