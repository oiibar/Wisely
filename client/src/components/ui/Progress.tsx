/**
 * Budget usage bar. The bar caps at 100 % visually; the label carries the
 * exact numbers, so colour is never the only signal.
 */
export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const ratio = max > 0 ? value / max : 0
  const tone = ratio > 1 ? 'bg-danger' : ratio >= 0.85 ? 'bg-warn' : 'bg-accent'
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      aria-valuetext={`${Math.round(ratio * 100)}%`}
      className="h-2 w-full overflow-hidden rounded-full bg-raised"
    >
      <div
        className={`h-full rounded-full ${tone}`}
        style={{ width: `${Math.min(ratio, 1) * 100}%` }}
      />
    </div>
  )
}
