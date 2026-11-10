# Contributing

## Workflow

1. Create a branch from `master`: `feat/<topic>`, `fix/<topic>`, `docs/<topic>`, `chore/<topic>`.
2. Commit with [Conventional Commits](https://www.conventionalcommits.org/)
   (`feat(budgets): copy last month's limits`, `fix(transactions): …`).
3. Open a pull request using the template. CI must pass before merging.
4. Add an entry under **Unreleased** in `CHANGELOG.md` for user-visible changes.
5. Releases are cut by tagging `vX.Y.Z` (see `docs/deployment.md`).

## Local setup

Follow the README "Local setup" section. For day-to-day development it is
fastest to run the database and Mailpit in Docker and the apps on the host
with hot reload:

```bash
docker compose up -d db mailpit
cd server && cp .env.example .env   # set JWT_SECRET
npm ci && npm run migration:run && npm run seed && npm run start:dev   # API on :4200
# new terminal
cd client && npm ci && npm run dev  # http://localhost:3200, proxies /api to :4200
```

E-mails sent by the API land in Mailpit at http://localhost:8027.

## Quality gates

Run these before pushing; CI runs the same commands.

| | `server/` | `client/` |
|---|---|---|
| Format | `npm run format:check` | `npm run format:check` |
| Lint | `npm run lint` | `npm run lint` |
| Types | `npm run typecheck` | `npm run typecheck` |
| Tests | `npm test && npm run test:e2e` | `npm test` |
| Build | `npm run build` | `npm run build` |

API tests (`npm run test:e2e`) need the `wisely_test` database; end-to-end
tests (`client/`, `npm run test:e2e`) need the full stack running. See
`docs/testing.md`.

## Conventions

- **Backend:** controllers stay thin; business rules and ownership checks
  live in services; validation in DTOs; every query on user data is scoped
  by `user_id`; every new endpoint has an explicit guard and an API test for
  its authorization rules; schema changes are new migrations.
- **Money and dates:** amounts are integer cents everywhere (`*Cents`
  fields); transaction dates are `YYYY-MM-DD` strings. No floating-point
  arithmetic on money ([ADR 0006](docs/adr/0006-integer-cents-and-date-only-transactions.md)).
- **Aggregates:** totals, budget spend and counts are computed in SQL on the
  server; the client only displays them ([ADR 0007](docs/adr/0007-server-side-aggregates.md)).
- **Frontend:** API calls go through RTK Query endpoints in `src/api/`;
  pure logic (formatting, validation) lives outside components and has unit
  tests; components are keyboard accessible and labelled; no
  `dangerouslySetInnerHTML`.
- **Security:** never commit secrets or real personal or financial data;
  never log credentials or tokens.
- **Docs:** update `docs/api.md` for API changes and add an ADR in
  `docs/adr/` when an architectural decision changes.
