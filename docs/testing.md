# Testing

## Strategy

| Layer | Tool | Location | What it covers |
|---|---|---|---|
| Server unit | Jest | `server/src/**/*.spec.ts` | Token hashing and TTL parsing (`auth/tokens.service.spec.ts`), CSRF origin middleware (`common/middleware/csrf-origin.middleware.spec.ts`) |
| API and integration | Jest + Supertest + real PostgreSQL | `server/test/*.e2e-spec.ts` | Endpoints through the real HTTP pipeline (`configureApp` is shared with `main.ts`): auth flows, refresh rotation and reuse, CSRF, e-mail verification, password reset (`auth`); category CRUD, case-insensitive uniqueness, counts, delete semantics, IDOR (`categories`); transaction create/idempotency/`clientId` scoping, edit/delete, filters, search, sort, pagination, CSV export (signed amounts, formula guard, 400 on an inverted range), ownership (`transactions`); budget upsert idempotency, spent counting only that month's expenses in that category, December/year boundary, delete, 404 for unknown or foreign budgets and categories, report summary with per-category and uncategorised breakdown, empty ranges, zero-filled monthly series (`budgets-reports`); profile, password change, health, error body, request id, metrics, security headers, token cleanup (`users-health`); auth rate limit (`rate-limit`) |
| Migrations | Jest global setup | `server/test/global-setup.ts` | Fresh schema from migrations, then down and up again, before every API test run |
| Client unit | Vitest | `client/tests/unit` | Pure helpers (formatting, validation, API error mapping, redirect safety, ids) |
| Client components | Vitest + Testing Library (jsdom) | `client/tests/components` | Rendering and interaction of individual components |
| End-to-end | Playwright + axe | `client/tests/e2e` | User journeys against the running Docker stack; public pages, redirects, 404, wrong credentials; accessibility scans. A desktop project runs everything; a Pixel 7 project runs the smoke tests |
| Load | k6 | not yet written for Wisely | See [`performance.md`](performance.md) |
| Smoke | shell | `scripts/smoke-test.sh` | Health, SPA fallback, auth boundary on `/users/me` and `/transactions`, hidden metrics, `robots.txt` after a deploy |

### Gaps at the time of writing

- Client component tests cover the transaction dialog (validation, payload
  in cents, `clientId` reuse on retry), the month picker and the progress
  bar. The list pages (transactions, categories, budgets, dashboard) are
  covered by the Playwright journey, not by component tests.
- `reports.service.ts#addMonths` is covered only indirectly through the API
  tests.

Tests are meant to be deterministic: e-mail uses the log transport (and an
in-memory capture in the API tests), API suites create their own users, and
no test calls a third-party service.

## Running the suites

API tests need PostgreSQL on `localhost:5435` with a `wisely_test`
database. The Compose `db` service provides the server:

```bash
docker compose up -d db
docker compose exec db psql -U wisely -c "CREATE DATABASE wisely_test"   # once
```

```bash
# server/
npm run format:check && npm run lint && npm run typecheck
npm test                 # unit
npm run test:e2e         # API and integration (real Postgres)
npm run test:cov:all     # unit + API with a combined coverage report

# client/
npm run format:check && npm run lint && npm run typecheck
npm test                 # unit + component
npm run test:cov         # unit + component coverage
npm run test:e2e         # Playwright; needs the stack on http://localhost:3200
PW_CHANNEL=chrome npm run test:e2e   # use the installed Chrome instead of Playwright's Chromium
```

Override the test database with `TEST_DATABASE_URL` and the Playwright target
with `E2E_BASE_URL`. `server/test/setup-env.ts` fixes the rest of the test
environment (log mail transport, high throttle limits, Swagger off).

## Results

No test run has been recorded for the v1 rework yet. Pass counts and
coverage figures will be added here, with the date and environment of the
run, once the suites have been run against the finished v1 code. Until then
this document makes no claim about pass rates or coverage. There is no
coverage gate in CI.

## CI

`.github/workflows/ci.yml` runs on every push to `master`/`main` and every
pull request:

- **API:** format, lint, typecheck, unit tests with coverage, API tests
  against a Postgres 17 service container, build, and
  `npm audit --omit=dev --audit-level=high`.
- **Web:** format, lint, typecheck, unit and component tests, production
  build, `npm audit`.
- **End-to-end:** builds and starts the full Compose stack with a generated
  `JWT_SECRET`, runs migrations and the seed, then Playwright and
  `scripts/smoke-test.sh`. On failure it uploads the Playwright report and
  prints the stack logs.
- **Container images:** builds both images and scans them with Trivy
  (critical and high, fixed vulnerabilities only).
- **Secret scan:** Gitleaks over the full history.

The CI workflow exists in the repository; whether it passes on the current
branch is shown by GitHub, not asserted here.
