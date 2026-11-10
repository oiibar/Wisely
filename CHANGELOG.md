# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

The v1 rework: the 2025 budget manager rebuilt into a production-ready
application. Not yet released or deployed.

### Added

- Transaction date (`occurredOn`, calendar date) separate from the creation
  time, and an optional note.
- Transaction list with filters (date range, type, category or
  uncategorised), case-insensitive search in title and note, sorting by date
  or amount, and pagination.
- Idempotent transaction creation through a client-generated `clientId`
  (retries never create duplicates; a reused id with different data is
  rejected with `409`).
- CSV export of the filtered transactions, streamed, with signed amounts
  and protection against spreadsheet formula injection.
- Monthly budgets per category with spent and remaining amounts.
- Reports: date-range summary with per-category breakdown, and monthly
  income versus expense for charts, computed in SQL.
- Categories with transaction counts, case-insensitive unique names and a
  limit of 100 per user; deleting a category keeps its transactions as
  uncategorised and removes its budgets.
- Account lifecycle: e-mail verification (with resend), password reset by
  e-mail, password change, display currency (12 currencies, display only),
  log out everywhere, account deletion with password confirmation.
- Sessions in HttpOnly `SameSite=Lax` cookies (`wsl_access`,
  `wsl_refresh`) with a 15-minute access token and rotating refresh tokens
  with reuse detection.
- Security hardening: Argon2id, CSRF origin check, rate limiting (global and
  on auth endpoints), Helmet and nginx security headers, strict DTO
  validation, consistent error bodies with request ids.
- Observability: structured pino logs with redaction, request ids,
  Prometheus metrics, liveness and readiness endpoints, optional Sentry.
- Versioned SQL migrations, a deterministic development seed
  (`demo@wisely.dev`), and database constraints for money, dates and
  ownership (composite foreign keys).
- Docker images for API and web, a Docker Compose stack with PostgreSQL and
  Mailpit, a prepared production override with Caddy, backup, restore,
  deploy and smoke-test scripts.
- CI (lint, typecheck, unit and API tests against PostgreSQL, Playwright
  against the Compose stack, image scanning, secret scanning) and a release
  workflow publishing images to GHCR.
- Documentation: product requirements, architecture, API, database,
  security, testing, deployment, operations runbook, disaster recovery,
  performance, and ADRs 0001–0008.

### Changed

- Money is stored as integer cents (`amount_cents`, `limit_cents`) and ids
  are UUIDs.
- The client talks to the API on the same origin under `/api/v1`; the API
  base URL is no longer hard-coded.
- The client is rebuilt on React 19, React Router 7, RTK Query, Vite 7 and
  Tailwind 3 with new dashboard, transactions, categories, budgets and
  account pages (in progress).

### Removed

- TypeORM `synchronize: true`; the schema is owned by migrations.
- The token stored in `localStorage`.
- Hard-coded database connection details in the source.
- `server/vercel.json` and references to several hosting providers.

### Security

- CORS is restricted to an allow-list instead of every origin.
- A hosted database password committed in `c9c6c46` (and later commits) is
  still in the public Git history and must be rotated by the owner; see
  `SECURITY.md`.
