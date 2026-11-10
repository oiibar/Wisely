# ADR 0001: Modular monolith on the existing NestJS + React stack

- Status: Accepted
- Date: 2026-11-10

## Context

The original Wisely (2025) used NestJS, TypeORM and PostgreSQL on the server
and React with Redux Toolkit, Vite, Tailwind and Recharts on the client. The
v1 rework had to fix schema handling (`synchronize: true`), authorization
and session handling, and add dates, filters, budgets, reports, export and
the account lifecycle. The product has one role, five tables and small
expected traffic.

## Decision

Keep the stack. Run one API process and one static web container. Organise
the API as NestJS feature modules (`auth`, `users`, `categories`,
`transactions`, `budgets`, `reports`, `mail`, `health`, `metrics`, plus
`config`, `database`, `common`) and the client as pages and feature folders
over shared `api`, `components` and `lib`.

## Consequences

- One deployable per tier and one database. Local setup is one
  `docker compose up`.
- Modules talk through exported services; for example `transactions` and
  `budgets` call `CategoriesService.assertOwned` instead of querying the
  categories repository. The one deliberate exception is `reports`, which
  runs read-only SQL across `transactions` and `categories`
  ([ADR 0007](0007-server-side-aggregates.md)). This keeps a later split
  possible.
- Scaling is vertical first, then more API replicas behind Caddy. Rate
  limiting is per process today and would need a shared store (Redis) with
  several replicas; the token cleanup job is idempotent and can run on every
  replica.

## Alternatives

- **Rewrite in another stack.** Rejected: the stack was not the problem, and
  a rewrite throws away working code and familiarity.
- **Separate services for auth and finance data.** Rejected: network hops,
  two deployables and distributed failure modes with no benefit at this size.
