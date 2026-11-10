# ADR 0004: Versioned migrations instead of `synchronize`

- Status: Accepted
- Date: 2026-11-10

## Context

The original API ran TypeORM with `synchronize: true` against its database
(`server/src/app.module.ts`). `synchronize` alters the schema to match the
entities on every start: renaming or retyping a column can silently drop
data, and it leaves no reviewable record of schema changes. The v1 schema
also needs constraints TypeORM cannot express from entities alone
(composite ownership foreign keys, `ON DELETE SET NULL` of a single column,
an expression unique index on `lower(name)`, check constraints).

## Decision

- `synchronize` is `false` everywhere, and `dropSchema` is never set. Both
  live in one place, `buildDataSourceOptions` in
  `server/src/database/typeorm.config.ts`, shared by the app, the migration
  CLI and the seed script.
- The schema is defined by hand-reviewed SQL migrations in
  `server/src/database/migrations` (v1: `1762800000000-InitialSchema.ts`).
  Constraints that protect data (positive bounded amounts, first-of-month
  budgets, uniqueness, ownership foreign keys with cascade or set-null) are
  in the database, not only in DTOs.
- Production runs migrations as a separate one-off step (`migrate` service,
  `scripts/deploy.sh`), after a backup and before the new API starts.
- Applied migrations are never edited; changes ship as new migrations.

## Consequences

- Restarting or redeploying the API never touches data.
- Schema changes are visible in review and reversible with `down`.
- Developers must write a migration for every entity change; the API e2e
  suite runs against a migrated database (up, down, up), so a missing or
  broken migration fails tests.

## Alternatives

- **`synchronize` in development only.** Rejected: the development schema
  drifts from what production runs, and such flags reach production easily,
  as the original code shows.
