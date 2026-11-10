# Disaster recovery

## Objectives

These are targets for the prepared single-host deployment, not measured
values. No production environment exists yet to measure them.

| | Target | How |
|---|---|---|
| RPO (max data loss) | 24 h; less with more frequent backups | Nightly logical backup, plus one before every deploy |
| RTO (time to restore) | About 30 minutes | Fresh VM, `git clone`, `.env` from the secret store, restore script |

## What must be backed up

| Item | Where | Notes |
|---|---|---|
| PostgreSQL data | `pgdata` volume | With `scripts/backup-db.sh`, never by copying the volume of a running database |
| Secrets | server `.env` | Keep a copy in a password manager or secret store, never in Git |
| TLS certificates | `caddy_data` volume | Optional; Caddy reissues them automatically |

Code and images are reproducible from Git tags and GHCR.

## Backups

```bash
./scripts/backup-db.sh
# -> backups/wisely-YYYYmmdd-HHMMSS.dump (pg_dump custom format, compressed)
```

The script runs `pg_dump` inside the `db` container, writes to a temporary
file and renames it only when the dump completed, checks that the archive
is readable and contains the `transactions` table, and deletes dumps older
than `RETENTION_DAYS` (default 14). `backups/` is ignored by Git.

Nightly cron on the server (as the deploy user):

```cron
15 3 * * * cd /srv/wisely && COMPOSE="docker compose -f compose.yml -f compose.prod.yml" BACKUP_DIR=/srv/wisely/backups ./scripts/backup-db.sh >> /var/log/wisely-backup.log 2>&1
```

**Off-site copy:** a backup on the same disk does not survive losing the
VM. Sync `backups/` to object storage after the dump, for example
`rclone copy /srv/wisely/backups remote:wisely-backups --max-age 48h`,
with bucket versioning and a lifecycle rule matching the retention.

Users can also export their own transactions as CSV at any time; that is a
convenience for them, not part of the recovery plan (it does not include
categories without transactions, budgets or accounts).

## Restore

**Rehearsal (safe, recommended monthly):** restores into the scratch
database `wisely_restore_check`, prints row counts for `users`,
`categories`, `transactions`, `budgets` and `migrations`, and drops it.

```bash
./scripts/restore-db.sh backups/wisely-YYYYmmdd-HHMMSS.dump
```

**Real restore:** stops `api` and `web`, terminates open connections,
recreates the database from the dump and starts both again.

```bash
./scripts/restore-db.sh backups/<file>.dump --replace
./scripts/smoke-test.sh https://$DOMAIN
```

If the dump predates the current code's migrations, run
`$COMPOSE run --rm migrate` before the API starts serving.

## Full host loss

1. Provision a VM following steps 1 to 4 of [`deployment.md`](deployment.md),
   restoring `.env` from the secret store.
2. `$COMPOSE up -d --wait db`
3. Fetch the latest off-site dump and run `./scripts/restore-db.sh <dump> --replace`.
4. `$COMPOSE run --rm migrate && $COMPOSE up -d --wait`
5. Point DNS at the new VM and run `./scripts/smoke-test.sh https://$DOMAIN`.

## Verification log

| Date | Environment | Backup | Restore check | Result |
|---|---|---|---|---|
| – | – | – | – | Not yet rehearsed for Wisely |

No backup/restore rehearsal has been recorded for the Wisely schema yet.
Run `backup-db.sh` and `restore-db.sh` against the seeded local stack and
record the result here (date, dump size, row counts). After a production
host exists, rehearse there after the first deploy and monthly after that.
