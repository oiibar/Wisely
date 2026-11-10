# ADR 0007: Server-side SQL aggregates for reports, budgets and counts

- Status: Accepted
- Date: 2026-11-10

## Context

The dashboard needs income, expense and balance for a period, spending by
category, income versus expense per month, and budget progress; the
categories page shows a transaction count per category. The original API
computed its income and expense totals by loading every transaction of that
type into Node and summing them with `reduce` (`findAllByType`), so the cost
of one number grew with the whole history. Per-row lookups (for example one
count query per category) would add N+1 query patterns on top.

## Decision

All aggregates are computed by PostgreSQL in a single query per endpoint,
scoped by `user_id`, and the API returns the numbers:

| Endpoint | Query shape |
|---|---|
| `GET /reports/summary?from&to` | `SUM(amount_cents) FILTER (WHERE type = 'income' / 'expense')`, `COUNT(*)`, `GROUP BY category_id, c.name` over `transactions LEFT JOIN categories`; totals summed from the groups |
| `GET /reports/monthly?months` | Same sums `GROUP BY date_trunc('month', occurred_on)`; missing months zero-filled in Node |
| `GET /budgets?month` | One query over `budgets JOIN categories` with a correlated `SUM` of the category's expenses in the month |
| `GET /categories` | One query with a correlated `COUNT(*)` of transactions per category |

The queries use the indexes `IDX_transactions_user_date` and
`IDX_transactions_category_date`. Report ranges are bounded (summary at most
10 years, monthly at most 24 months). Reports use parameterised raw SQL via
the `DataSource` because they read across modules and need `FILTER`.

## Consequences

- Totals are correct regardless of pagination and identical for every
  client.
- Request cost does not grow with the number of categories or budgets in
  round trips; it grows with the rows in the requested range, which the
  indexes and range limits bound.
- The client renders numbers and charts only; it never sums amounts.
- `reports` reads tables owned by other modules (the documented exception in
  [ADR 0001](0001-modular-monolith.md)); a schema change to `transactions`
  must update the report SQL, which API tests are meant to cover.

## Alternatives

- **Compute in Node after loading rows.** Simple, but loads a user's whole
  history for a single number and moves CPU work onto the event loop.
- **Pre-aggregated rollup tables or materialised views.** Faster at very
  large volumes but needs write-time maintenance or refresh scheduling;
  kept as the scale path in [`performance.md`](../performance.md).
- **Client-side aggregation of the paginated list.** Wrong as soon as there
  is more than one page.
