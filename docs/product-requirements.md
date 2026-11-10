# Product requirements

## Overview

Wisely is a personal budget manager for the web. A user records income and
expense transactions, groups them into their own categories, sets a monthly
spending limit per category, and sees where the month stands: income,
expenses, balance, budget progress and spending by category.

The scope comes from the original 2025 repository (sign up and log in,
categories, income and expense transactions, totals, a chart). Version 1
makes that scope correct and safe and adds what a real budgeting tool needs:
a transaction date, filtering and search, monthly budgets, CSV export, and
the account lifecycle of a multi-user product (e-mail verification, password
reset, sessions that can be revoked, account deletion).

## Problem

Keeping a budget in a spreadsheet works until it does not: categories drift,
nobody remembers whether the rent was already entered, and "how much is left
for groceries this month" needs a formula someone has to maintain. Many
apps handle this by linking bank accounts, which is more access than many
people want to give.

The original Wisely recorded transactions, but it had no transaction date
(only the time a row was created), no budgets, no export, a schema
recreated by `synchronize: true`, CORS open to every origin, a 30-day JWT in
`localStorage`, and a hosted database credential in the source code.

## Target users

- **Individuals tracking their own money by hand** who want a quick way to
  record transactions and see whether they are within their monthly limits.
- **People who want their data portable**: everything can be exported as
  CSV at any time.

## Roles and permissions

One role, *user*, plus anonymous visitors. All financial data is private to
its owner. There is no admin surface.

| Action | Visitor | User |
|---|---|---|
| Landing page, sign up, log in, forgot/reset password, verify e-mail | ✓ | ✓ |
| Dashboard (month summary, budget progress, charts) | – | own only |
| Create, list, filter, edit, delete, export transactions | – | own only |
| Create, rename, delete categories | – | own only |
| Set and remove monthly budgets | – | own only |
| Manage account (username, currency, password, sessions, deletion) | – | own only |

## Functional requirements

1. **Accounts:** sign up with e-mail, username and password; log in and out;
   log out everywhere; e-mail verification (with resend); password reset by
   e-mail; change username, display currency and password; delete the
   account and all of its data after confirming the password.
2. **Transactions:** each transaction has a type (`income` or `expense`), a
   title (1–100 characters), a positive amount (stored in integer cents), a
   calendar date (`occurred_on`, `YYYY-MM-DD`, between 1970-01-01 and
   2100-12-31), an optional category and an optional note (up to 500
   characters). Creating a transaction is idempotent through a
   client-generated `clientId`, so a retried submit never creates a
   duplicate. Transactions can be edited and deleted.
3. **Transaction list:** paginated (1–100 per page, default 20), sorted by
   date or amount in either direction, filtered by date range (inclusive),
   type, category or "uncategorised", and searched case-insensitively in
   title and note.
4. **CSV export:** the current filter can be downloaded as CSV. Expenses are
   negative so a column sum is the balance. The file is safe to open in a
   spreadsheet (formula injection is neutralised).
5. **Categories:** per-user, case-insensitively unique names (1–40
   characters), at most 100 per user, listed with the number of transactions
   in each. Deleting a category keeps its transactions (they become
   uncategorised) and removes its budgets.
6. **Budgets:** one monthly limit per category and month (set or replace,
   remove). Each budget shows what was spent (sum of that category's
   expenses in the month) and what remains (negative when over budget).
7. **Reports:** a summary for any date range of up to ten years (income,
   expense, balance, transaction count and a per-category breakdown), and
   income versus expense per month for the last 1–24 months (default 6),
   zero-filled for months without transactions.
8. **Display currency:** each user picks one of 12 ISO 4217 codes (USD, EUR,
   GBP, KZT, RUB, TRY, JPY, CNY, INR, CAD, AUD, CHF) used to format amounts.
   It is a display setting only; amounts are never converted.

## Pages

| Route | Access | Purpose |
|---|---|---|
| `/` | public | Landing page |
| `/login`, `/signup` | guests | Log in, create an account |
| `/forgot-password`, `/reset-password`, `/verify-email` | public | Password reset request and completion, e-mail verification (links from e-mails) |
| `/dashboard` | user | Month summary (income, expense, balance), budget progress, monthly income-vs-expense chart, spending by category |
| `/transactions` | user | Filterable, sortable, paginated table; create/edit/delete dialog; CSV export |
| `/categories` | user | Category CRUD with transaction counts |
| `/budgets` | user | Per-month limits per category with progress |
| `/account` | user | Username, currency, change password, verify e-mail, log out everywhere, delete account |
| anything else | public | 404 page |

Protected routes redirect anonymous visitors to `/login?redirect=<path>`.

## Non-functional requirements

- **Correctness of money:** amounts are integers in minor units (cents) end
  to end; no floating-point arithmetic on stored values. Dates are calendar
  dates, independent of time zones
  ([ADR 0006](adr/0006-integer-cents-and-date-only-transactions.md)).
- **Security:** ownership enforced by the API (and, for category
  references, by composite foreign keys in the database); no secrets in the
  repository; see [`security.md`](security.md).
- **Accessibility:** Web Content Accessibility Guidelines 2.1 level AA intent: semantic HTML, labelled controls,
  keyboard operation, visible focus; automated axe checks in the Playwright
  suite.
- **Performance:** aggregates (summary, monthly report, budget spend,
  category counts) are computed by PostgreSQL in one query each, not by
  loading rows into Node ([ADR 0007](adr/0007-server-side-aggregates.md)).
  Target: p95 API latency under 300 ms at 50 concurrent virtual users on one
  API instance. This has **not yet been measured for Wisely**; see
  [`performance.md`](performance.md).
- **Reliability:** liveness and readiness probes, graceful shutdown,
  migrations as an explicit deploy step, scripted backup and restore.
- **Portability:** runs with Docker Compose; no paid service is needed
  locally (Mailpit catches e-mail).

## User stories and acceptance criteria

**US1: Record a transaction.** As a user I want to enter an expense in a few
seconds.
- Title, amount, type and date are required; category and note are optional.
- Submitting twice (double click, flaky network, retry) creates one
  transaction: the same `clientId` returns the stored one with `200`.
- The dashboard and budget progress reflect the new transaction.

**US2: Find a transaction.** As a user I want to find last month's
electricity bill.
- I can filter by date range, type and category (including
  "uncategorised") and search title and note.
- `%` and `_` in the search are matched literally.
- Paging through results never shows a row twice or skips one.

**US3: Stay within budget.** As a user I want to know how much I can still
spend on dining out this month.
- Setting a limit for a category and month replaces any earlier limit for
  that pair.
- Spent is the sum of that category's expenses dated in that month;
  remaining is limit minus spent and may be negative.

**US4: See my month.** As a user I want a one-screen overview.
- The dashboard shows income, expenses and balance for the month, budget
  progress, a monthly income-vs-expense chart and spending by category.

**US5: Keep my data mine.** As a user I want my data private and portable.
- Another user's transaction, category or budget ids answer `404` for read,
  edit and delete; another user's category cannot be attached to my
  transaction or budget.
- CSV export contains only my transactions and is safe to open in a
  spreadsheet.
- Deleting my account deletes all my categories, transactions, budgets and
  sessions.

**US6: Recover access.** As a user who forgot my password I want to reset it.
- The request form answers the same way for unknown e-mails.
- The link works once and expires after one hour (default); resetting
  signs out every session.

## Non-goals

Out of scope for v1: bank connections or statement import, multi-currency
accounts and conversion, recurring or scheduled transactions, shared or
family budgets, receipts and attachments, offline mode, native apps,
multi-factor authentication, an admin back office.

## Success criteria

- No transaction is lost or duplicated across restarts and retried requests
  (API tests cover idempotent creation; migrations never drop data).
- Ownership is covered by API tests for every resource.
- The main journey (sign up, add categories and transactions, set a budget,
  see the dashboard, export, delete the account) passes in Playwright in CI.
- The load-test thresholds in `performance.md` pass once the test has been
  run against Wisely.

## Data stored

| Data | Purpose | Retention |
|---|---|---|
| E-mail, username, display currency, Argon2id password hash, verification timestamp | Authentication, recovery, formatting | Until the account is deleted |
| Categories (name) | Grouping transactions and budgets | Until deleted by the user or with the account |
| Transactions (type, title, amount in cents, date, category, note, client id, timestamps) | Core product data | Until deleted by the user or with the account |
| Budgets (category, month, limit in cents) | Monthly limits | Until deleted by the user, with the category, or with the account |
| Hashed refresh, verification and reset tokens with user agent and IP | Sessions and abuse investigation | Purged one day after expiry; deleted with the account |

No analytics, tracking cookies or third-party scripts are used.

## Expected scale

Portfolio and small-community scale: hundreds to low thousands of users,
each with up to tens of thousands of transactions. One API instance and one
PostgreSQL database are sized for this; the scale path is in
`performance.md`.
