# Performance

> **Status: not yet measured for Wisely.** No load test, bundle measurement
> or query-plan profiling has been run against this codebase. This document
> describes the design choices that affect performance and the method that
> will be used to measure it. Results will be added with the date, machine
> and exact command once they exist.

## Design choices already in place

- **Aggregates in SQL, not in Node** ([ADR 0007](adr/0007-server-side-aggregates.md)):
  - `GET /reports/summary`: one `GROUP BY category_id` with
    `SUM(...) FILTER (WHERE type = ...)` over the user's date range.
  - `GET /reports/monthly`: one `GROUP BY date_trunc('month', occurred_on)`;
    empty months are zero-filled in Node (at most 24 points).
  - `GET /budgets`: one query; spent per budget is a correlated `SUM`
    subquery on the category index.
  - `GET /categories`: one query; the transaction count per category is a
    correlated `COUNT(*)` subquery.
  No endpoint loads a user's full history into memory.
- **Indexes match the hot queries** (see [database.md](database.md#indexes-and-the-queries-they-serve)):
  `IDX_transactions_user_date (user_id, occurred_on DESC, id DESC)` for the
  list, filters, export and reports, and the partial
  `IDX_transactions_category_date` for per-category reads and budget spend.
- **Bounded work per request:** list pages at most 100 rows; monthly report
  at most 24 months; summary range at most 10 years; 10 s
  `statement_timeout`; 5 s pool connection timeout.
- **Streaming export:** CSV is produced in batches of 1000 rows from an
  async generator and not buffered by nginx (`proxy_buffering off`) or Caddy
  (`flush_interval -1`), so memory stays flat for any history size.
- **Static assets:** fingerprinted and served with
  `Cache-Control: public, max-age=31536000, immutable`; `index.html` is
  `no-cache`. nginx gzips text assets; Caddy adds zstd/gzip in production.
  No `manualChunks` in `vite.config.ts`, so shared code is not forced into a
  chart chunk; chart-heavy pages can be lazy-loaded to keep Recharts out of
  the first-load bundle.

## Known costs

- The transaction list uses `OFFSET` pagination with `COUNT(*)`
  (`getManyAndCount`). Deep pages of a very large history get slower
  linearly. Keyset pagination on `(occurred_on, created_at, id)` is the next
  step if that becomes visible.
- The CSV export also pages with `OFFSET` in batches of 1000; for very large
  histories a keyset cursor would keep each batch constant-time.
- Search uses `ILIKE '%…%'`, which cannot use a B-tree index. It is bounded
  by the `user_id` filter; a `pg_trgm` index would be the fix if one user's
  history grows large.

## Load test method (planned)

A k6 script (`tests/load/`, **not yet written**) will model a logged-in
user's session:

1. `GET /reports/summary` for the current month and `GET /reports/monthly`
   (dashboard),
2. `GET /budgets?month=<current>`,
3. `GET /transactions?page=1&limit=20`, with a filtered or searched query in
   a fraction of iterations,
4. `POST /transactions` with a fresh `clientId` (and occasionally a replay
   of the previous one, to exercise the idempotent path), cleaned up in
   `teardown`,
5. sleep 1 s.

Planned conditions and thresholds:

- One API container (`DATABASE_POOL_MAX=10`) against the seeded `demo`
  account; ramp to 50 virtual users.
- `THROTTLE_LIMIT` raised for the run only, because one load generator is
  one IP and would otherwise be limited to 120 requests per minute by
  design.
- Thresholds: error rate under 1% and p95 under 300 ms per endpoint
  (the target in [product-requirements.md](product-requirements.md)).

```bash
# once tests/load/session.js exists
THROTTLE_LIMIT=1000000 docker compose up -d --wait api
docker run --rm -i --network wisely_default -e BASE_URL=http://api:4000 \
  grafana/k6:1.3.0 run - < tests/load/session.js
docker compose up -d --wait api   # restore normal limits
```

Results from a developer laptop show relative behaviour and headroom only,
not production capacity; repeat on the production host before using them
for capacity planning.

## Results

| Date | Environment | Test | Result |
|---|---|---|---|
| – | – | – | Not yet measured |

## Scale path

- One API process uses one CPU core. Next step: several `api` replicas
  behind Caddy, with the rate-limit counters moved to Redis so limits are
  shared (the token cleanup is idempotent and safe to run on every replica).
- If reports become slow for users with very long histories, add monthly
  per-user, per-category rollups maintained on write, or a materialised
  view refreshed periodically.
