# Deployment diagram

Prepared single-host production topology (`compose.yml` +
`compose.prod.yml`). No host has been provisioned yet. See
[ADR 0008](../adr/0008-single-host-docker-deployment.md) and
[deployment.md](../deployment.md).

```mermaid
flowchart TB
  Internet((Internet)) -- "80/443 only" --> FW

  subgraph Host["Linux VM (Docker Engine) — not provisioned"]
    FW["Host firewall<br/>allow 22 (admin IPs), 80, 443"]
    subgraph Net["Docker network: wisely_default (private)"]
      Caddy["caddy:2.10<br/>Let's Encrypt certs<br/>volume: caddy_data"]
      Web["wisely-web<br/>nginx-unprivileged :8080<br/>static SPA, healthcheck"]
      Api["wisely-api<br/>NestJS :4000<br/>non-root, tini, healthcheck"]
      Db[("postgres:17.6<br/>volume: pgdata<br/>no published port")]
    end
    Backups["backups/<br/>pg_dump custom format<br/>14-day retention + off-site copy"]
  end

  SMTP["External SMTP provider"]

  FW --> Caddy
  Caddy -- "/api/*" --> Api
  Caddy -- "/metrics → 404" --> Caddy
  Caddy -- "everything else" --> Web
  Api --> Db
  Api --> SMTP
  Db -. "scripts/backup-db.sh (cron)" .-> Backups

  GH["GitHub Actions<br/>CI · image scan · release"] -- "push images" --> GHCR[(ghcr.io)]
  GH -- "SSH: scripts/deploy.sh<br/>(after environment approval)" --> Host
  Host -- "docker pull" --> GHCR
```

## Local stack

```mermaid
flowchart LR
  Dev((Developer browser)) -- "localhost:3200" --> Web["web (nginx :8080)"]
  Web -- "/api/*" --> Api["api :4000<br/>(host 127.0.0.1:4200)"]
  Api --> Db[("db :5432<br/>host 127.0.0.1:5435")]
  Api -- "SMTP :1025" --> Mailpit["mailpit<br/>UI 127.0.0.1:8027<br/>SMTP 127.0.0.1:1027"]
  Dev -- "localhost:8027" --> Mailpit
```

The `migrate` and `seed` one-off services sit in the `tools` profile and run
the same API image with a different entrypoint command. When the API runs
on the host instead (`npm run start:dev`), it listens on 4200 and sends
mail to Mailpit on `localhost:1027`.
