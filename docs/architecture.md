# Architecture

Wisely is a personal budget manager: users record income and expense
transactions in their own categories, set monthly budgets per category and
see month summaries and charts. It is a single-page React client and a
NestJS API backed by PostgreSQL, packaged as Docker containers for one host.

Diagrams: [system](diagrams/system-architecture.md) ·
[database](diagrams/database-erd.md) · [auth flows](diagrams/auth-sequences.md) ·
[deployment](diagrams/deployment.md). Decisions: [ADRs](adr/).

## Components

| Component | Tech | Responsibility |
|---|---|---|
| Web (`client/`) | React 19, React Router 7, Redux Toolkit + RTK Query, Vite 7, Tailwind 3, Recharts | Landing and auth pages, dashboard, transactions, categories, budgets, account. Built to static files and served by nginx. |
| API (`server/`) | NestJS 11, TypeORM 0.3, class-validator, Argon2id, pino, prom-client, Terminus | Auth and sessions, categories, transactions, budgets, reports, CSV export, health and metrics. |
| Database | PostgreSQL 17 | `users`, `categories`, `transactions`, `budgets`, `auth_tokens`. Schema owned by migrations. |
| Edge | nginx (in the web image), Caddy in production | Same-origin routing of `/api`, security headers, TLS (Caddy). |
| Mail | SMTP (Mailpit locally) or a log transport | Verification and password-reset e-mails. |

The API is a modular monolith ([ADR 0001](adr/0001-modular-monolith.md)):

| Module | Contents |
|---|---|
| `config` | Joi-validated environment (`env.validation.ts`), typed `AppConfigService`. The process refuses to start on invalid config. |
| `database` | TypeORM options shared by the app, migration CLI and seed (`typeorm.config.ts`), migrations, seed. |
| `auth` | Signup, login, refresh rotation, logout, logout everywhere, e-mail verification, password reset, JWT strategy and guard, periodic purge of expired tokens. |
| `users` | Current-user profile (username, currency), password change, account deletion, Argon2id hashing. |
| `categories` | Category CRUD with per-category transaction counts; `assertOwned` used by transactions and budgets. |
| `transactions` | Transaction CRUD, idempotent create on `clientId`, filtered/sorted/paginated list, streamed CSV export. |
| `budgets` | Monthly limit per category (`PUT` upsert), list with spent and remaining computed in SQL. |
| `reports` | Read-only aggregates: date-range summary with per-category breakdown, monthly income vs expense. |
| `mail` | Templated e-mails over SMTP, or a log transport for development and tests. |
| `health` | Liveness and readiness (database ping) via Terminus. |
| `metrics` | Prometheus registry, per-request RED metrics interceptor, `GET /metrics`. |
| `common` | Exception filter, CSRF origin middleware, decorators, validators, CSV and money helpers. |

## Request flow

```
browser ─▶ nginx (web container) or Caddy (prod) ─▶ API ─▶ PostgreSQL
           /api/* proxied, everything else is the SPA
```

Inside the API, in order (`bootstrap.ts`, `app.module.ts`):

1. **pino-http** assigns a request id: a well-formed incoming `X-Request-Id`
   (8–64 chars of `[A-Za-z0-9._-]`) is reused, otherwise a UUID is minted. It
   is echoed in the response header. Credentials, cookies and token fields are
   redacted from logs. Health and metrics requests are not logged.
2. **Helmet** sets a `default-src 'none'` CSP for JSON responses (relaxed only
   for Swagger UI under `/api/docs`), and HSTS in production.
3. Body parsers (JSON limit 1 MB), cookie parser, CORS (allow-list from
   `CORS_ORIGINS`, credentials on).
4. **CsrfOriginMiddleware**: a state-changing request that carries a cookie
   must send an `Origin` or `Referer` from the allow-list, otherwise `403`.
5. **ThrottlerGuard**: a default bucket (120 requests per 60 s per IP) and an
   `auth` bucket (10 per 60 s) on credential and token endpoints only.
6. **JwtAuthGuard** on protected routes: the access token is read from the
   `wsl_access` cookie or an `Authorization: Bearer` header.
7. **ValidationPipe** with `whitelist` and `forbidNonWhitelisted`: unknown
   properties are rejected.
8. Controller → service. Services scope every query by the caller's user id,
   so another user's transaction, category or budget is indistinguishable
   from a missing one (`404`). Category references are additionally
   enforced by composite foreign keys `(category_id, user_id)`.
9. **AllExceptionsFilter** turns every error into one JSON shape with the
   request id. Postgres unique violations become `409`, check and
   foreign-key violations `400`, anything else `500` without internals. 5xx
   errors are logged and sent to Sentry when configured.
10. **MetricsInterceptor** records `http_requests_total` and
    `http_request_duration_seconds` labelled by method, route template and
    status.

`trust proxy` is set to exactly one hop when `TRUST_PROXY=true`, because both
nginx and Caddy overwrite `X-Forwarded-For`. Rate limiting therefore uses the
real client address and cannot be bypassed with a forged header.

## Authentication and sessions

See [ADR 0002](adr/0002-cookie-sessions-with-rotating-refresh-tokens.md) and the
[sequence diagrams](diagrams/auth-sequences.md).

- Passwords are hashed with Argon2id. Login answers the same `401` for an
  unknown e-mail and a wrong password, and runs a dummy verification for
  unknown e-mails so timing does not reveal which accounts exist.
- A session is two HttpOnly, `SameSite=Lax` cookies (`Secure` in production):
  `wsl_access`, a 15-minute HS256 JWT (`Path=/`), and `wsl_refresh`, 32
  random bytes stored only as a SHA-256 hash in `auth_tokens` (30-day
  default, `Path=/api/v1/auth`).
- Every refresh consumes the refresh token atomically and issues a new pair.
  Presenting an already-used token revokes all of that user's sessions.
- Password change and reset revoke every session. "Log out everywhere" does
  the same on request.
- Verification and reset tokens are single-use, hashed, and expire after 24 h
  and 1 h by default. Forgot-password always answers `202`, so it does not
  reveal which e-mails are registered. Completing a reset also marks the
  e-mail as verified (the link proves control of the inbox).
- Tokens never appear in response bodies. Expired tokens are purged every
  6 hours by an in-process interval (`TokenCleanupService`).

## Domain rules

- **Money** is stored as positive integer cents (`amount_cents`,
  `limit_cents`, 1 to 1,000,000,000); the sign comes from the transaction
  `type`. Formatting to decimals (`centsToDecimal`) uses integer arithmetic
  only ([ADR 0006](adr/0006-integer-cents-and-date-only-transactions.md)).
- **Dates**: a transaction has a calendar date `occurred_on` (`date`
  column, `YYYY-MM-DD`), independent of time zones. A budget's `month` is the
  first day of the month (database check). Month boundaries are computed as
  `[YYYY-MM-01, next month's 01)`.
- **Idempotent creation**: `POST /transactions` inserts with
  `ON CONFLICT (user_id, client_id) DO NOTHING`, then reads the row back.
  A replay with the same amount, type and date returns `200`; a different
  payload under the same `clientId` is `409`
  ([ADR 0003](adr/0003-idempotent-transaction-creation.md)).
- **Aggregates** (category transaction counts, budget spent, report summary
  and monthly series) are single SQL queries with `GROUP BY`, `SUM ... FILTER`
  or correlated subqueries ([ADR 0007](adr/0007-server-side-aggregates.md)).
- **Category deletion** sets `category_id` to null on its transactions
  (`ON DELETE SET NULL ("category_id")`) and cascades to its budgets.
- **Search** uses `ILIKE` on title and note with `%`, `_` and `\` escaped,
  so user input is matched literally.
- **CSV export** streams batches of 1000 rows ordered oldest first, with
  RFC 4180 quoting and a formula-injection guard (`common/csv/csv.ts`).

## Web client

- **Routing** (`app/router.tsx`): public pages (landing, login, signup,
  forgot/reset password, verify e-mail, 404) and protected pages
  (dashboard, transactions, categories, budgets, account) behind a guard
  that redirects to `/login?redirect=<path>`. `safeRedirect` in
  `lib/ids.ts` only accepts same-site relative paths. Chart-heavy pages can
  be lazy-loaded so Recharts is not part of the first-load bundle.
- **Server state** lives in RTK Query (`api/baseApi.ts`, `api/endpoints.ts`)
  with tags `Me`, `Categories`, `Transactions`, `Budgets` and `Reports`.
  Mutations invalidate the tags they affect, so the dashboard, budget
  progress and lists refetch after a change.
- **Session handling** (`api/baseApi.ts`): on a `401` the base query calls
  `/auth/refresh` once, shares that single refresh between concurrent
  requests, and retries. If refresh fails, the user is anonymous.
- **Creating transactions**: the dialog generates a `clientId` (UUID v4)
  when it opens and resends the same payload on retry, so a retry can never
  create a duplicate.
- **Local state** is limited to UI preferences persisted to `localStorage`
  with failure-tolerant access. The session never touches `localStorage`.

- **Code splitting**: the dashboard (the only page using Recharts) is a lazy
  route, so the chart library loads only there. The chart is `aria-hidden`
  and mirrored by a screen-reader table.

## Observability

| Signal | Where |
|---|---|
| Logs | pino JSON to stdout (pretty in development), one line per request with request id, method, URL, status, latency. Secrets redacted. |
| Request ids | `X-Request-Id` on every response; included in every error body; asked for in the bug-report template. |
| Metrics | `GET /metrics` (Prometheus): Node.js defaults prefixed `wisely_`, `http_requests_total`, `http_request_duration_seconds`. Not routed publicly by nginx or Caddy. |
| Health | `GET /api/v1/health/live` (process up) and `GET /api/v1/health/ready` (database ping, 1.5 s timeout). Used by Docker healthchecks and Caddy. |
| Errors | Sentry, only when `SENTRY_DSN` is set. Cookies, auth headers and bodies are stripped before sending. |

## Configuration

All configuration is environment variables, validated at start-up
(`server/src/config/env.validation.ts`). `.env.example` (Compose) and
`server/.env.example` (API on the host) document them; real `.env` files are
git-ignored. `JWT_SECRET` must be at least 32 characters. With
`MAIL_TRANSPORT=smtp`, `SMTP_HOST` is required.
