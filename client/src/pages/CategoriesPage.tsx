import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'react-toastify'
import {
  useCategoriesQuery,
  useCreateCategoryMutation,
  useDeleteCategoryMutation,
  useRenameCategoryMutation,
} from '@/api/endpoints'
import type { Category } from '@/api/types'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { TextField } from '@/components/ui/Field'
import { Alert, EmptyState } from '@/components/ui/Feedback'
import { Skeleton } from '@/components/ui/Spinner'
import { validateCategoryName } from '@/features/categories/validation'
import { errorMessage } from '@/lib/errors'
import { usePageTitle } from '@/lib/usePageTitle'

export function CategoriesPage() {
  usePageTitle('Categories')
  const { data: categories, isLoading, error, refetch } = useCategoriesQuery()
  const [createCategory, createState] = useCreateCategoryMutation()
  const [deleteCategory, deleteState] = useDeleteCategoryMutation()
  const [name, setName] = useState('')
  const [touched, setTouched] = useState(false)
  const [deleting, setDeleting] = useState<Category | null>(null)

  const nameError = touched ? validateCategoryName(name) : undefined

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (validateCategoryName(name)) return
    try {
      await createCategory({ name: name.trim() }).unwrap()
      toast.success('Category added')
      setName('')
      setTouched(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      <PageHeader
        title="Categories"
        description="Group transactions and set budgets per category."
      />

      <form onSubmit={onCreate} noValidate className="card flex flex-wrap items-start gap-3 p-4">
        <div className="min-w-[12rem] flex-1">
          <TextField
            label="New category"
            placeholder="e.g. Groceries"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            error={nameError}
            autoComplete="off"
          />
        </div>
        <Button type="submit" className="mt-7" loading={createState.isLoading}>
          Add category
        </Button>
      </form>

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
        <div className="card space-y-3 p-4" aria-busy="true" aria-label="Loading categories">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : !categories?.length ? (
        <EmptyState title="No categories yet">
          Add categories such as Groceries, Rent or Salary to group your transactions.
        </EmptyState>
      ) : (
        <ul className="card divide-y divide-border/60" aria-label="Categories">
          {categories.map((c) => (
            <CategoryRow key={c.id} category={c} onDelete={() => setDeleting(c)} />
          ))}
        </ul>
      )}

      <Dialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete "${deleting?.name ?? ''}"?`}
        description={
          deleting?.transactionCount
            ? `Its ${deleting.transactionCount} transaction${deleting.transactionCount === 1 ? '' : 's'} are kept as uncategorised. Budgets for this category are removed.`
            : 'Budgets for this category are removed.'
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
                  await deleteCategory(deleting.id).unwrap()
                  toast.success('Category deleted')
                  setDeleting(null)
                } catch (err) {
                  toast.error(errorMessage(err))
                }
              }}
            >
              Delete category
            </Button>
          </>
        }
      />
    </div>
  )
}

function CategoryRow({ category, onDelete }: { category: Category; onDelete: () => void }) {
  const [renameCategory, renameState] = useRenameCategoryMutation()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(category.name)
  const error = validateCategoryName(name)

  if (editing) {
    return (
      <li className="p-4">
        <form
          noValidate
          className="flex flex-wrap items-start gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            if (error) return
            try {
              await renameCategory({ id: category.id, name: name.trim() }).unwrap()
              toast.success('Category renamed')
              setEditing(false)
            } catch (err) {
              toast.error(errorMessage(err))
            }
          }}
        >
          <div className="min-w-[12rem] flex-1">
            <TextField
              label={`Rename ${category.name}`}
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              error={error}
              // eslint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
            />
          </div>
          <div className="mt-7 flex gap-2">
            <Button type="submit" size="md" loading={renameState.isLoading}>
              Save
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setName(category.name)
                setEditing(false)
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      </li>
    )
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 p-4">
      <div>
        <p className="font-medium">{category.name}</p>
        <Link
          to={`/transactions?categoryId=${category.id}`}
          className="text-xs text-muted hover:text-fg hover:underline"
        >
          {category.transactionCount} transaction{category.transactionCount === 1 ? '' : 's'}
        </Link>
      </div>
      <div className="flex gap-1">
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Rename ${category.name}`}
          onClick={() => setEditing(true)}
        >
          Rename
        </Button>
        <Button variant="ghost" size="sm" aria-label={`Delete ${category.name}`} onClick={onDelete}>
          Delete
        </Button>
      </div>
    </li>
  )
}
