# Deployment

> **Status:** Wisely runs locally with Docker Compose. A production
> configuration (`compose.prod.yml`, Caddy, release workflow, deploy script)
> is prepared, but **no hosting provider has been chosen and no public
> environment exists.** Nothing in this repository claims a live
> deployment, and the production path below has not been exercised on a
> real server.

Target when a host is chosen: one Linux VM with Docker Engine. Caddy
terminates TLS and routes `/api/*` to the API and everything else to the web
container (nginx serving the built SPA)
([ADR 0008](adr/0008-single-host-docker-deployment.md)).

## Environments

| Environment | How it runs | Config |
|---|---|---|
| Local (Docker) | `docker compose up -d --build --wait` | `.env` from `.env.example`; Mailpit; Swagger on; web `127.0.0.1:3200`, API `127.0.0.1:4200`, Postgres `127.0.0.1:5435`, Mailpit UI `127.0.0.1:8027` and SMTP `127.0.0.1:1027` |
| Local (host) | `npm run start:dev` in `server/`, `npm run dev` in `client/`, with `docker compose up -d db mailpit` | `server/.env` from `server/.env.example` (API on 4200, SMTP to Mailpit on 1027); Vite on 3200 proxies `/api` to 4200 |
| Test / CI | GitHub Actions; Postgres service container; Compose stack for Playwright | `server/test/setup-env.ts`, generated `JWT_SECRET` |
| Production (prepared, not provisioned) | `compose.yml` + `compose.prod.yml` behind Caddy | Server `.env` (mode 600) |

Inside the Compose network the API listens on `4000` and the web container
on `8080`; the host ports above are only bindings on `127.0.0.1`. The
`migrate` and `seed` one-off services are in the `tools` profile and reuse
the API image.

`compose.prod.yml` removes every published port except Caddy's 80 and 443,
requires a strong `POSTGRES_PASSWORD`, forces `NODE_ENV=production`, secure
cookies, real SMTP and `SWAGGER_ENABLED=false`, puts Mailpit in an unused
profile, builds the web image with `SITE_URL=https://$DOMAIN` (used for
`robots.txt` and `sitemap.xml`), and rotates logs at 10 MB × 5 files per
service.

## Local quick start

```bash
cp .env.example .env            # then set JWT_SECRET
docker compose up -d --build --wait
docker compose run --rm migrate
docker compose run --rm seed    # optional demo data
```

Open http://localhost:3200 (log in as `demo@wisely.dev` /
`Demo-password-1` after seeding) and http://localhost:8027 for the e-mails
Mailpit caught.

## Environment variables (production)

| Variable | Required | Notes |
|---|---|---|
| `JWT_SECRET` | yes | At least 32 characters: `openssl rand -hex 48` |
| `POSTGRES_PASSWORD` | yes | Strong value; `POSTGRES_USER` and `POSTGRES_DB` default to `wisely` |
| `DOMAIN`, `ACME_EMAIL` | yes | Caddy obtains Let's Encrypt certificates for `DOMAIN` |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` | yes | `SMTP_PORT` defaults to 587 |
| `MAIL_FROM` | recommended | An address on a domain with SPF, DKIM and DMARC for the SMTP provider |
| `SENTRY_DSN` | no | Enables error reporting |
| `THROTTLE_LIMIT`, `AUTH_THROTTLE_LIMIT` | no | Defaults 120 and 10 per minute per IP |
| `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL` | no | Defaults `15m` and `30d` |

`APP_URL`, `CORS_ORIGINS`, `TRUST_PROXY` and `COOKIE_SECURE` are set by
`compose.prod.yml` from `DOMAIN`. The full list with defaults is in
`server/src/config/env.validation.ts`.

## First-time server setup (when a host exists)

1. **VM:** Ubuntu 24.04 LTS with Docker Engine and the Compose plugin. Create
   a non-root deploy user in the `docker` group. Sizing has not been measured;
   1 vCPU and 2 GB RAM is a starting point.
2. **Firewall:** allow 22 (admin IPs only), 80 and 443; disable SSH password
   login.
   ```bash
   ufw default deny incoming && ufw allow from <admin-ip> to any port 22 \
     && ufw allow 80 && ufw allow 443 && ufw enable
   ```
3. **DNS:** `A`/`AAAA` records for `DOMAIN` and `www.DOMAIN` pointing at the
   VM. Ports 80 and 443 must be reachable for certificate issuance.
4. **Code and secrets:**
   ```bash
   sudo mkdir -p /srv/wisely && sudo chown deploy: /srv/wisely
   git clone https://github.com/oiibar/Wisely.git /srv/wisely && cd /srv/wisely
   cp .env.example .env && chmod 600 .env   # then fill in the table above
   ```
5. **Start:**
   ```bash
   export COMPOSE="docker compose -f compose.yml -f compose.prod.yml"
   $COMPOSE build                 # or pull release images, see below
   $COMPOSE up -d --wait db
   $COMPOSE run --rm migrate
   $COMPOSE up -d --wait
   ./scripts/smoke-test.sh https://$DOMAIN
   ```
   Do not run the `seed` service in production: it creates demo accounts
   with a published password.
6. **Backups:** install the cron job and off-site copy from
   [`disaster-recovery.md`](disaster-recovery.md).

### Managed PostgreSQL instead

Override `DATABASE_URL` (it is built from the `POSTGRES_*` values in
`compose.yml`) with the provider URL for the `api`, `migrate` and `seed`
services, set `DATABASE_SSL=true` (and `DATABASE_CA_CERT` if the provider
uses a private CA), drop the `db` dependency, and use the provider's
backups after verifying a restore.

## Releases (CI/CD)

1. Merge to `master` with CI green.
2. Tag: `git tag v1.0.0 && git push origin v1.0.0`.
3. `.github/workflows/release.yml` builds both images with
   `APP_VERSION=v1.0.0` and pushes `ghcr.io/<owner>/wisely-api:v1.0.0` and
   `ghcr.io/<owner>/wisely-web:v1.0.0` (plus `latest`).
4. The `deploy` job waits for approval on the `production` environment,
   then runs `scripts/deploy.sh` on the server over SSH: **pre-deploy backup,
   pull and retag images, migrate, `up -d --no-build --wait`, smoke test**,
   and records the version in `.deployed-version`.

The deploy job is skipped until the repository variable `DEPLOY_HOST` is
set, which is the case today. `deploy.sh` pulls from `ghcr.io/oiibar` by
default; override with `REGISTRY`.

## Rollback

Migrations are written to stay compatible with the previous release, so an
application rollback is a redeploy of the previous tag:

```bash
cd /srv/wisely
git checkout v1.0.0
APP_VERSION=v1.0.0 DOMAIN=<domain> ./scripts/deploy.sh
```

To undo the latest migration (rare; only when the release that needs it is
gone):

```bash
$COMPOSE run --rm migrate migrate-revert
```

If data was damaged, restore the pre-deploy backup that `deploy.sh` wrote
(see `disaster-recovery.md`).

## Repository settings (manual, owner only)

These cannot be set from code and are **not configured yet**:

- **Branch protection** on `master`: require pull requests and the CI
  checks (API, Web, End-to-end, Container images, Secret scan); disallow
  force pushes.
- **Environment** `production` with required reviewers, so deploys wait for
  approval.
- **Variables:** `DEPLOY_HOST`, `DEPLOY_USER`, `DOMAIN`.
- **Secret:** `DEPLOY_SSH_KEY` (private key of the deploy user; the public
  key goes in the server's `authorized_keys`).
- **GHCR visibility:** packages pushed by Actions are private by default.
  Make `wisely-api` and `wisely-web` public, or give the server a read
  token (`docker login ghcr.io`) before the first deploy.
- **Security features:** Dependabot alerts and security updates, private
  vulnerability reporting, secret scanning.
