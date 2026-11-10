import { type FormEvent, useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import {
  useCategoriesQuery,
  useCreateTransactionMutation,
  useUpdateTransactionMutation,
} from '@/api/endpoints'
import type { Transaction, TransactionType } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Alert } from '@/components/ui/Feedback'
import { errorMessage } from '@/lib/errors'
import { uuid } from '@/lib/ids'
import {
  type TransactionFormValues,
  emptyForm,
  formFromTransaction,
  toInput,
  validateTransaction,
} from './transactionForm'

interface Props {
  open: boolean
  onClose: () => void
  /** Edit this transaction; omit to create a new one. */
  transaction?: Transaction | null
}

const TYPES: Array<{ value: TransactionType; label: string }> = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
]

export function TransactionDialog({ open, onClose, transaction }: Props) {
  const editing = Boolean(transaction)
  const { data: categories = [] } = useCategoriesQuery(undefined, { skip: !open })
  const [create, createState] = useCreateTransactionMutation()
  const [update, updateState] = useUpdateTransactionMutation()
  const [values, setValues] = useState<TransactionFormValues>(emptyForm)
  const [touched, setTouched] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  // One idempotency key per opened form: a retried submit cannot create a duplicate.
  const clientId = useRef(uuid())

  useEffect(() => {
    if (!open) return
    setValues(transaction ? formFromTransaction(transaction) : emptyForm())
    setTouched(false)
    setServerError(null)
    clientId.current = uuid()
  }, [open, transaction])

  const errors = touched ? validateTransaction(values) : {}
  const set = <K extends keyof TransactionFormValues>(key: K, value: TransactionFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }))
  const saving = createState.isLoading || updateState.isLoading

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (Object.keys(validateTransaction(values)).length) return
    setServerError(null)
    try {
      if (transaction) {
        await update({ id: transaction.id, ...toInput(values) }).unwrap()
        toast.success('Transaction updated')
      } else {
        await create({ clientId: clientId.current, ...toInput(values) }).unwrap()
        toast.success('Transaction added')
      }
      onClose()
    } catch (err) {
      setServerError(errorMessage(err))
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={editing ? 'Edit transaction' : 'New transaction'}>
      <form className="space-y-4" noValidate onSubmit={onSubmit} aria-label="Transaction">
        {serverError && <Alert tone="error">{serverError}</Alert>}

        <fieldset>
          <legend className="mb-1.5 block text-sm font-medium">Type</legend>
          <div className="grid grid-cols-2 gap-2">
            {TYPES.map((t) => (
              <label
                key={t.value}
                className={`flex h-10 cursor-pointer items-center justify-center rounded-lg border text-sm font-medium transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${
                  values.type === t.value
                    ? t.value === 'income'
                      ? 'border-ok bg-ok/10 text-ok'
                      : 'border-danger bg-danger/10 text-danger'
                    : 'border-border text-muted hover:text-fg'
                }`}
              >
                <input
                  type="radio"
                  name="type"
                  value={t.value}
                  checked={values.type === t.value}
                  onChange={() => set('type', t.value)}
                  className="sr-only"
                />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>

        <TextField
          label="Title"
          value={values.title}
          maxLength={100}
          onChange={(e) => set('title', e.target.value)}
          error={errors.title}
          autoComplete="off"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Amount"
            inputMode="decimal"
            placeholder="0.00"
            value={values.amount}
            onChange={(e) => set('amount', e.target.value)}
            error={errors.amount}
            autoComplete="off"
          />
          <TextField
            label="Date"
            type="date"
            min="1970-01-01"
            max="2100-12-31"
            value={values.occurredOn}
            onChange={(e) => set('occurredOn', e.target.value)}
            error={errors.occurredOn}
          />
        </div>
        <SelectField
          label="Category"
          value={values.categoryId}
          onChange={(e) => set('categoryId', e.target.value)}
          options={[
            { value: '', label: 'Uncategorised' },
            ...categories.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <TextAreaField
          label="Note (optional)"
          value={values.note}
          maxLength={500}
          rows={2}
          onChange={(e) => set('note', e.target.value)}
          error={errors.note}
        />

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {editing ? 'Save changes' : 'Add transaction'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
