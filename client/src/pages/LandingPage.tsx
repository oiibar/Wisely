import { Link } from 'react-router'
import { useMeQuery } from '@/api/endpoints'
import { buttonClass } from '@/components/ui/buttonClass'
import { usePageTitle } from '@/lib/usePageTitle'

const FEATURES = [
  {
    title: 'Every transaction in one place',
    body: 'Record income and expenses with a date, category and note. Search, filter by month, type or category, and sort by date or amount.',
  },
  {
    title: 'Monthly budgets that keep score',
    body: 'Set a limit per category for each month. Wisely shows what you have spent and what is left, and flags categories that go over.',
  },
  {
    title: 'A dashboard that answers "where did it go?"',
    body: 'Income, spending and balance for the month, spending by category and a six-month income-versus-expense chart.',
  },
  {
    title: 'Your data stays yours',
    body: 'Private to your account, exportable as CSV at any time, and deleted completely when you delete your account.',
  },
]

export function LandingPage() {
  usePageTitle('')
  const { data: user } = useMeQuery()

  return (
    <div className="mx-auto max-w-6xl px-4">
      <section className="flex flex-col items-center gap-6 py-16 text-center sm:py-24">
        <p className="rounded-full border border-border px-3 py-1 text-xs text-muted">
          Personal budget manager
        </p>
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
          Know where your money goes.{' '}
          <span className="text-accent">Decide where it goes next.</span>
        </h1>
        <p className="max-w-xl text-base text-muted sm:text-lg">
          Wisely tracks your income and expenses, keeps monthly budgets per category and shows the
          month at a glance, without connecting to your bank.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          {user ? (
            <Link to="/dashboard" className={buttonClass('primary', 'lg')}>
              Open your dashboard
            </Link>
          ) : (
            <>
              <Link to="/signup" className={buttonClass('primary', 'lg')}>
                Create a free account
              </Link>
              <Link to="/login" className={buttonClass('secondary', 'lg')}>
                Log in
              </Link>
            </>
          )}
        </div>

        {/* Illustration of the dashboard tiles, not live data. */}
        <div
          className="card mt-6 grid w-full max-w-2xl gap-4 p-6 text-left sm:grid-cols-3"
          aria-hidden="true"
        >
          {[
            ['Income', '$4,200.00', 'text-ok'],
            ['Spent', '$2,815.40', 'text-danger'],
            ['Balance', '+$1,384.60', 'text-fg'],
          ].map(([label, value, tone]) => (
            <div key={label}>
              <p className="text-xs text-muted">{label}</p>
              <p className={`tabular mt-1 text-2xl font-semibold ${tone}`}>{value}</p>
            </div>
          ))}
          <div className="sm:col-span-3">
            <div className="flex justify-between text-xs text-muted">
              <span>Groceries</span>
              <span>$412 of $500</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-raised">
              <div className="h-2 w-[82%] rounded-full bg-accent" />
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="features" className="pb-20">
        <h2 id="features" className="sr-only">
          Features
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li key={f.title} className="card p-6">
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted">{f.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
