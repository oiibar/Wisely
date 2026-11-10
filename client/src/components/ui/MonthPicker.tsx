import { useId } from 'react'
import { addMonths, formatMonth, isMonth } from '@/lib/dates'
import { Button } from './Button'

/** Previous / next buttons around a native month input. */
export function MonthPicker({ value, onChange }: { value: string; onChange: (m: string) => void }) {
  const id = useId()
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Month">
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Previous month (${formatMonth(addMonths(value, -1))})`}
        onClick={() => onChange(addMonths(value, -1))}
      >
        ‹
      </Button>
      <label htmlFor={id} className="sr-only">
        Month
      </label>
      <input
        id={id}
        type="month"
        value={value}
        onChange={(e) => isMonth(e.target.value) && onChange(e.target.value)}
        className="h-8 rounded-lg border border-border bg-bg px-2 text-sm text-fg focus:border-accent focus:outline-none"
      />
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Next month (${formatMonth(addMonths(value, 1))})`}
        onClick={() => onChange(addMonths(value, 1))}
      >
        ›
      </Button>
    </div>
  )
}
