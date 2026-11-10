# ADR 0006: Money as integer cents and transactions as date-only

- Status: Accepted
- Date: 2026-11-10

## Context

The original `transactions` table had an `amount` column fed from a
JavaScript number and no date of its own: the only date was `created_at`,
the moment the row was inserted. That makes it impossible to enter last
week's receipt on the right day, and it ties "which month does this belong
to" to the server's clock and time zone.

Money in floating point accumulates rounding errors (`0.1 + 0.2`), and
JavaScript numbers lose integer precision above 2^53. Budgets and reports
compare sums against limits, so off-by-a-cent results are visible bugs.

## Decision

- **Amounts** are positive integers in minor units: `amount_cents` and
  `limit_cents` are `integer` columns with check constraints
  `> 0 AND <= 1,000,000,000` (10 million in major units). The direction of
  a transaction comes from `type` (`income` / `expense`), never from a
  negative amount. The API accepts and returns `amountCents` /
  `limitCents` as integers; the client converts to and from the decimal
  shown in forms.
- **Sums** are computed by PostgreSQL (`SUM` over `integer` returns
  `bigint`) and converted to numbers only for the response; with the
  per-row ceiling and realistic row counts a user's totals stay far below
  2^53.
- **Formatting** for CSV uses `centsToDecimal` (integer division and
  remainder), never float maths. The UI formats with the user's display
  currency; amounts are never converted between currencies.
- **Dates**: a transaction has `occurred_on date NOT NULL`, the calendar day
  the money moved, sent as `YYYY-MM-DD`. It has no time and no time zone.
  `created_at` stays as an audit field and a tie-breaker for ordering.
- **Months**: a budget's `month` is a `date` constrained to the first day of
  the month; month ranges are `[YYYY-MM-01, next YYYY-MM-01)`. The monthly
  report's "current month" is computed in UTC.

## Consequences

- No rounding errors and exact comparisons of spent versus limit.
- Every currency is treated as having two decimal places. Currencies with
  zero (JPY) or three decimals are displayed with the UI's formatting rules
  but stored the same way; true per-currency minor units would need a
  migration and are out of scope while amounts are display-only.
- A user in a time zone far from UTC sees the "current month" of the
  monthly report switch at UTC midnight, not local midnight.
- The single-transaction ceiling (10,000,000.00) is a deliberate guard
  against typos and garbage input.

## Alternatives

- **`numeric(12,2)`.** Exact, but returned as strings by `pg`, and every
  layer has to agree on decimal handling; integers are simpler end to end.
- **Signed amounts.** Saves the `type` column but makes "positive amount"
  impossible to enforce and invites sign bugs in sums.
- **`timestamptz` for the transaction time.** Precise, but forces a time
  zone decision for every entry and every month boundary for no product
  benefit.
