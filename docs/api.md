# API

REST + JSON under `/api/v1`. The live OpenAPI document is at `/api/docs`
(Swagger UI) and `/api/docs/openapi.json` when `SWAGGER_ENABLED=true`
(default locally, disabled in production by `compose.prod.yml`).

## Conventions

- **Versioning:** URI prefix `/api/v1`. Breaking changes would go to `/api/v2`.
- **Auth:** HttpOnly cookies `wsl_access` and `wsl_refresh`, set by signup,
  login and refresh. API clients may send `Authorization: Bearer <access token>`.
  Endpoints marked "user" below need a valid access token, otherwise `401`.
- **CSRF:** a `POST/PATCH/PUT/DELETE` that carries a cookie must send an
  `Origin` (or `Referer`) from the allow-list (`APP_URL`, `CORS_ORIGINS`),
  otherwise `403`. Browsers do this automatically.
- **Ownership:** every resource endpoint only sees the caller's data.
  Another user's transaction, category or budget answers `404`, exactly
  like a missing one.
- **IDs:** UUID v4. A malformed id in the path answers `400`.
- **Validation:** unknown body or query properties are rejected (`400`).
  Strings are trimmed and e-mails lower-cased. All validation messages are
  returned together.
- **Money:** integer minor units (cents), always positive; the sign comes
  from `type`. Field names end in `Cents`.
- **Dates:** calendar dates are `YYYY-MM-DD` strings; months are `YYYY-MM`.
  Timestamps (`createdAt`, `updatedAt`, `emailVerifiedAt`) are ISO 8601 UTC.
- **Limits:** JSON body 1 MB. Transaction pages hold 1 to 100 items
  (default 20). Monthly reports cover 1 to 24 months (default 6). A summary
  range may not exceed 10 years.
- **Rate limits** (per client IP, per 60 s window by default): 120 requests
  overall (`THROTTLE_LIMIT`), and 10 on signup, login, verify-email, resend,
  forgot and reset (`AUTH_THROTTLE_LIMIT`). Exceeding either answers `429`.
  Health and metrics endpoints are not limited.
- **Request id:** every response carries `X-Request-Id`. A valid incoming id
  is propagated. Include it in bug reports.

### Error format

Every error, from validation to `500`, has the same shape
(`ErrorResponseBody` in `common/filters/all-exceptions.filter.ts`):

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": ["Amount must be greater than zero"],
  "path": "/api/v1/transactions",
  "requestId": "4f0c2c1e-8d0e-4a35-9a51-0f3c1f8e2b7a",
  "timestamp": "2026-11-10T12:00:00.000Z"
}
```

`message` is a string, or an array of strings for validation errors. Database
unique violations map to `409` ("Resource already exists"), check and
foreign-key violations to `400` ("Request violates a data constraint"), and
anything unexpected to `500` with `"Something went wrong"` and no internals.

## Types

```ts
type TransactionType = 'income' | 'expense'
type Currency =
  | 'USD' | 'EUR' | 'GBP' | 'KZT' | 'RUB' | 'TRY'
  | 'JPY' | 'CNY' | 'INR' | 'CAD' | 'AUD' | 'CHF'

interface User {
  id: string
  email: string
  username: string
  currency: Currency // display only; amounts are never converted
  emailVerifiedAt: string | null
  createdAt: string
  updatedAt: string
}

interface Category {
  id: string
  name: string
  transactionCount: number
  createdAt: string
  updatedAt: string
}

interface Transaction {
  id: string
  clientId: string
  type: TransactionType
  title: string
  amountCents: number // > 0
  occurredOn: string // YYYY-MM-DD
  note: string | null
  category: { id: string; name: string } | null // null = uncategorised
  createdAt: string
  updatedAt: string
}

interface Paginated<T> { items: T[]; total: number; page: number; limit: number; totalPages: number }

interface Budget {
  id: string
  month: string // YYYY-MM
  category: { id: string; name: string }
  limitCents: number
  spentCents: number // sum of the category's expenses in the month
  remainingCents: number // limit − spent; negative when over budget
}

interface Summary {
  from: string
  to: string
  incomeCents: number
  expenseCents: number
  balanceCents: number
  transactionCount: number
  byCategory: { categoryId: string | null; name: string | null; incomeCents: number; expenseCents: number }[]
}

interface MonthlyPoint { month: string; incomeCents: number; expenseCents: number }
```

## Auth

| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/auth/signup` | – | `{email, username, password}` | `201 {user, accessTokenExpiresIn}` + cookies; sends a verification e-mail | `400`, `409` e-mail registered, `429` |
| POST | `/auth/login` | – | `{email, password}` | `200 {user, accessTokenExpiresIn}` + cookies | `401` "Email or password is incorrect", `429` |
| POST | `/auth/refresh` | refresh cookie | – | `200 {user, accessTokenExpiresIn}` + rotated cookies | `401` (cookies cleared); reuse of a consumed token also revokes every session |
| POST | `/auth/logout` | refresh cookie (optional) | – | `204`, session revoked, cookies cleared | |
| POST | `/auth/logout-all` | user | – | `204`, every session revoked, cookies cleared | `401` |
| POST | `/auth/verify-email` | – | `{token}` | `204` | `400` invalid or expired link, `429` |
| POST | `/auth/verify-email/resend` | user | – | `204` (no-op if already verified) | `401`, `429` |
| POST | `/auth/password/forgot` | – | `{email}` | `202 {message}` whether or not the account exists | `400`, `429` |
| POST | `/auth/password/reset` | – | `{token, password}` | `204`, every session revoked | `400` invalid or expired link, `429` |

Passwords: 8–128 characters with at least one letter and one digit. Usernames:
3–20 characters of letters, digits, `.`, `-`, `_`. Tokens: 20–128
characters. `accessTokenExpiresIn` is in seconds. Tokens are never returned
in bodies.

## Users (current user only)

| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | `/users/me` | user | – | `200 User` | `401` |
| PATCH | `/users/me` | user | `{username?, currency?}` | `200 User` | `400`, `401` |
| PUT | `/users/me/password` | user | `{currentPassword, newPassword}` | `204`, every session revoked | `400`, `401` wrong current password |
| DELETE | `/users/me` | user | `{password}` | `204`, account and all data deleted, cookies cleared | `401` wrong password |

There is no admin surface and no endpoint that lists or reads other users.

## Categories

All endpoints need a user.

| Method | Path | Input | Success | Errors |
|---|---|---|---|---|
| GET | `/categories` | – | `200 Category[]`, sorted by name (case-insensitive) | |
| POST | `/categories` | body `{name}` (1–40 chars) | `201 Category` | `400`, `409` name taken (case-insensitive) or 100-category limit |
| PATCH | `/categories/:id` | body `{name}` | `200 Category` | `400`, `404`, `409` |
| DELETE | `/categories/:id` | – | `204`; its transactions become uncategorised, its budgets are removed | `400`, `404` |

## Transactions

All endpoints need a user.

| Method | Path | Input | Success | Errors |
|---|---|---|---|---|
| GET | `/transactions` | query: filters (below), `sort` (`occurredOn` \| `amount`, default `occurredOn`), `order` (`asc` \| `desc`, default `desc`), `page` (≥1, default 1), `limit` (1–100, default 20) | `200 Paginated<Transaction>` | `400` |
| POST | `/transactions` | body `{clientId, type, title, amountCents, occurredOn, categoryId?, note?}` | `201 Transaction` created, or `200 Transaction` replay | `400`, `404` category, `409` |
| GET | `/transactions/export` | query: filters (below) | `200 text/csv` attachment | `400` |
| GET | `/transactions/:id` | – | `200 Transaction` | `400`, `404` |
| PATCH | `/transactions/:id` | body: any of `type, title, amountCents, occurredOn, categoryId, note` | `200 Transaction` | `400`, `404` |
| DELETE | `/transactions/:id` | – | `204` | `400`, `404` |

**Filters** (shared by list and export): `from`, `to` (inclusive
`YYYY-MM-DD`; `from` after `to` is `400`), `type` (`income` \| `expense`),
`categoryId` (UUID, or `none` for uncategorised), `q` (up to 100 characters,
case-insensitive substring of title or note; `%` and `_` are literal).

Ties in sort order are broken by `created_at` and `id`, so pages never
overlap or skip rows.

### Creating a transaction (idempotent)

```http
POST /api/v1/transactions
Content-Type: application/json

{
  "clientId": "0b8f2f0e-4a0f-4e7a-9d65-1b2a3c4d5e6f",
  "type": "expense",
  "title": "Weekly groceries",
  "amountCents": 4599,
  "occurredOn": "2026-11-08",
  "categoryId": "5d1c2b7e-3f0a-4c1d-9e2f-8a7b6c5d4e3f",
  "note": null
}
```

- `clientId`: UUID, generated by the client once per new transaction.
- `amountCents`: integer, 1 to 1,000,000,000.
- `occurredOn`: strict `YYYY-MM-DD`, between 1970-01-01 and 2100-12-31.
- `categoryId`: optional; omit or `null` for uncategorised. Must be one of
  the caller's categories (`404` otherwise).
- `note`: optional, up to 500 characters; an empty string becomes `null`.

| Situation | Response |
|---|---|
| New `clientId` | `201` with the stored transaction |
| Same `clientId`, same type, amount and date (a retry) | `200` with the already stored transaction; nothing is inserted |
| Same `clientId`, different type, amount or date | `409` "clientId was already used for a different transaction" |

Retries are safe under concurrency: the unique `(user_id, client_id)`
constraint decides. A `clientId` is scoped per user. See
[ADR 0003](adr/0003-idempotent-transaction-creation.md).

### CSV export

`GET /transactions/export?from=2026-11-01&to=2026-11-30` streams
`attachment; filename="wisely-transactions-YYYY-MM-DD.csv"` with
`Content-Type: text/csv; charset=utf-8` and `Cache-Control: no-store`. Rows
are oldest first, read in batches of 1000, so memory stays flat for any
history size. Lines end with CRLF.

```csv
date,type,title,category,amount,note
2026-11-01,income,Monthly salary,Salary,4200.00,
2026-11-03,expense,Apartment rent,Rent,-1400.00,
2026-11-08,expense,'=SUM(A1:A9),,-12.50,"Lunch, with team"
```

Amounts are decimal strings computed with integer arithmetic; expenses are
negative so a column sum is the balance. Fields are quoted per RFC 4180. A
value that starts with `=`, `+`, `-`, `@`, tab or carriage return is
prefixed with `'`, so spreadsheet apps treat it as text, unless it is a
plain number (`-?digits[.digits]`). The signed `amount` therefore stays a
plain number (`-45.99`) and remains numeric in spreadsheets, while a title
such as `-cmd` or `=SUM(A1)` is neutralised.

The filter is validated before any CSV header is set: an invalid filter
(for example `from` after `to`) answers `400` with the usual JSON error
body, not a partial CSV.

## Budgets

All endpoints need a user.

| Method | Path | Input | Success | Errors |
|---|---|---|---|---|
| GET | `/budgets` | query `month` (`YYYY-MM`, required) | `200 Budget[]`, sorted by category name | `400` |
| PUT | `/budgets` | body `{month, categoryId, limitCents}` | `200 Budget` (created or replaced) | `400`, `404` category |
| DELETE | `/budgets/:id` | – | `204` | `400`, `404` |

`PUT` is an upsert on `(user, category, month)`: repeating it leaves exactly
one budget. `spentCents` is the sum of the category's **expense**
transactions dated in that month; income is not counted.

## Reports

All endpoints need a user. Both are computed by PostgreSQL in one query
([ADR 0007](adr/0007-server-side-aggregates.md)).

| Method | Path | Input | Success | Errors |
|---|---|---|---|---|
| GET | `/reports/summary` | query `from`, `to` (inclusive `YYYY-MM-DD`, required; at most 10 years apart) | `200 Summary`; `byCategory` sorted by expense, then income, descending; `categoryId: null` is uncategorised | `400` |
| GET | `/reports/monthly` | query `months` (1–24, default 6) | `200 MonthlyPoint[]`, oldest first, ending with the current UTC month, zero-filled | `400` |

## Health and metrics

| Method | Path | Success |
|---|---|---|
| GET | `/health/live` | `200 {status: "ok", uptime}` while the process serves HTTP |
| GET | `/health/ready` | `200` Terminus report when the database answers a ping within 1.5 s, else `503` |
| GET | `/metrics` (no `/api` prefix) | Prometheus text format. Returns `404` when `METRICS_ENABLED=false`. nginx and Caddy return `404` for it publicly; scrape it on the private network. |
