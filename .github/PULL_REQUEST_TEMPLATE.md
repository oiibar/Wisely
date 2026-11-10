## What

<!-- One or two sentences on what this PR changes. -->

## Why

<!-- Link the issue, or explain the problem being addressed. -->

## How to verify

- [ ] `npm run format:check && npm run lint && npm run typecheck && npm test` pass in `server/` and `client/`
- [ ] `npm run test:e2e` passes in `server/` (API tests against Postgres)
- [ ] Playwright updated if a user journey changed (`client/tests/e2e`)

## Checklist

- [ ] Schema change ships as a new migration (applied migrations are never edited)
- [ ] Authorization is enforced server-side and every query is scoped by `user_id` for any new endpoint
- [ ] Money stays in integer cents; aggregates are computed in SQL
- [ ] No secrets, tokens or real personal/financial data in code, logs or fixtures
- [ ] Docs updated (`docs/api.md`, `README.md`, an ADR if a decision changed)
- [ ] `CHANGELOG.md` entry under "Unreleased"
