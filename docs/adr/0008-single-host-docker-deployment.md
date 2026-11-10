# ADR 0008: Single host with Docker Compose and Caddy

- Status: Accepted (prepared; no host provisioned yet)
- Date: 2026-11-10

## Context

The original repository pointed at several hosts at once (a
`server/vercel.json`, commented-out Railway and Render API URLs in the
client, a client hard-wired to `http://localhost:10000/api`) and at a hosted
PostgreSQL instance whose credentials were in the code. The
app needs HTTPS, backups and repeatable deploys at portfolio-scale traffic,
without a budget for managed Kubernetes. No hosting provider has been chosen
yet, so the deployment must not depend on one.

## Decision

- One Linux VM runs Docker Compose (`compose.yml` + `compose.prod.yml`):
  Caddy (automatic Let's Encrypt), the web container, the API and PostgreSQL
  with a named volume. Only Caddy publishes ports.
- The same `compose.yml` is the local stack (with Mailpit and ports bound to
  `127.0.0.1`), so local and production differ only by the override file.
- Images are built and scanned in CI and published to GHCR on tagged
  releases. The server pulls them by tag through `scripts/deploy.sh`, which
  backs up, migrates, rolls out and smoke-tests. The deploy job is skipped
  until a host is configured.
- Terraform is not used: one VM does not justify it, and no provider is
  chosen yet.

## Consequences

- Cheap and easy to reason about. Rollback is redeploying the previous tag
  (plus a restore if a migration must be undone).
- The database shares the host. Moving to managed PostgreSQL is a
  `DATABASE_URL`, `DATABASE_SSL=true` and optional `DATABASE_CA_CERT` change.
- No zero-downtime guarantee: `docker compose up -d` restarts containers in
  seconds. Blue/green would need two API replicas behind Caddy.
- Until a host exists, everything about production (sizing, RPO/RTO,
  latency) is a target, not a measurement.

## Alternatives

- **PaaS (Render, Fly.io, Railway).** Less operations work but ties the
  deployment to one vendor's configuration format; still viable later since
  the images are standard.
- **Kubernetes.** Operational overhead far beyond the need.
