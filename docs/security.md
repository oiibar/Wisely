# Security

This document describes the security model as implemented. To report a
vulnerability see [`../SECURITY.md`](../SECURITY.md).

## Threat model

| Asset | Threat | Main controls |
|---|---|---|
| Accounts | Credential stuffing, brute force, session theft | Argon2id, auth rate limit, HttpOnly cookies, refresh rotation with reuse detection |
| Financial data (transactions, categories, budgets) | Another user reading, changing or deleting it (IDOR); attaching another user's category | Every query scoped by the authenticated user id; 404 for foreign ids; composite `(category_id, user_id)` foreign keys |
| Sessions | CSRF from another site | `SameSite=Lax` cookies plus Origin/Referer check on writes |
| Users' spreadsheets | Formula injection through exported titles, category names and notes | CSV fields quoted and formula-prefixed values neutralised |
| Service | Abuse, oversized payloads, expensive queries | Global and auth throttling, body limits, validated DTOs, page size ≤ 100, report range ≤ 10 years, 10 s statement timeout |
| Secrets | Leak through Git, images or logs | `.env` ignored, Gitleaks in CI, log redaction |

Attackers considered: anonymous internet users and authenticated users
attacking other users. Out of scope: a compromised host or Docker daemon.

## Authentication

| Aspect | Implementation |
|---|---|
| Password hashing | Argon2id, m=19 MiB, t=2, p=1 (OWASP 2024 minimum), in `users/password.service.ts` |
| Password policy | 8 to 128 characters with at least one letter and one number (`common/validators/password.validator.ts`); the client mirrors the rule |
| Credential errors | One message for unknown e-mail and wrong password; a dummy Argon2 verification equalises timing |
| Session | 15-minute JWT access cookie `wsl_access` and a 30-day opaque refresh cookie `wsl_refresh` (both configurable) |
| Cookie flags | `HttpOnly`, `SameSite=Lax`, `Secure` when `NODE_ENV=production` or `COOKIE_SECURE=true`; the refresh cookie is scoped to `Path=/api/v1/auth` |
| Refresh | Rotated on every use; presenting an already used refresh token revokes every session of that user and is logged |
| Logout | Revokes the current refresh token; "log out everywhere" revokes all |
| Revocation | Password change and password reset revoke every refresh token |
| E-mail verification | Single-use token, 24 h default, stored as a SHA-256 hash; consumed by a POST from the page, so link previews do not burn it |
| Password reset | Single-use token, 1 h default; a new request invalidates older links; identical `202` response for unknown e-mails |
| Rate limits | Per IP: 120 requests per minute globally, 10 per minute on signup, login, verification, resend and reset endpoints |
| MFA | Not implemented; listed as a future improvement |

## Authorization

- One role. Every resource and account endpoint requires `JwtAuthGuard`;
  nothing relies on the UI for protection.
- `CategoriesService`, `TransactionsService` and `BudgetsService` filter
  every read, update and delete by `user_id`. An id belonging to someone
  else answers **404**, so existence is not disclosed. Ids are UUIDs and
  validated with `ParseUUIDPipe`.
- A `categoryId` in a transaction or budget is checked with
  `CategoriesService.assertOwned` (`404` if it is not the caller's), and the
  composite foreign keys `(category_id, user_id) → categories(id, user_id)`
  make a cross-user reference impossible even if a code path forgot the
  check.
- Reports run parameterised SQL filtered by `t.user_id = $1`.
- The users API exposes only the current user (`/users/me`). Changing the
  password needs the current password; deleting the account needs the
  password and cascades to categories, transactions, budgets and tokens.
- Mass assignment is blocked by the global `ValidationPipe` (`whitelist`,
  `forbidNonWhitelisted`) and DTOs that expose only editable fields. The
  owner of a record and a transaction's `clientId` can never be changed by
  the client.

## Input validation

- Amounts and limits: integer cents, 1 to 1,000,000,000, also enforced by
  database check constraints.
- Dates: strict `YYYY-MM-DD` (`IsISO8601` strict), 1970-01-01 to 2100-12-31
  for transactions; months `YYYY-MM`; budgets' month is first-of-month in
  the database.
- Text: title 1–100, note ≤ 500, category name 1–40, search `q` ≤ 100;
  strings are trimmed. Search input is passed as a bound parameter with
  `%`, `_` and `\` escaped.
- `clientId`: UUID, unique per user. A replay with the same payload answers
  200 with the stored transaction; the same id with a different payload
  answers 409.
- Currency: one of 12 allowed ISO 4217 codes.
- Pagination: `limit` at most 100; monthly report at most 24 months;
  summary range at most 10 years.

## CSV export

`common/csv/csv.ts` quotes fields per RFC 4180 and prefixes any value
starting with `=`, `+`, `-`, `@`, tab or carriage return with a single
quote, so spreadsheet applications treat it as text. Plain numbers such as
the signed amount `-45.99` are not formulas and are left as numbers. The
filter is validated before streaming starts. The response is
`text/csv; charset=utf-8` with `Cache-Control: no-store`, streamed in
batches, and contains only the caller's rows.

## HTTP hardening

**API** (Helmet in `bootstrap.ts`): CSP `default-src 'none'; frame-ancestors 'none'`
(JSON only; a relaxed policy applies only to Swagger UI, which is off in
production), `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-site`,
HSTS in production, `x-powered-by` removed. CORS uses an explicit allow-list
with credentials. JSON body limit 1 MB. Request, header and keep-alive
timeouts bound slow clients (`main.ts`).

**Web** (nginx, `client/nginx/default.conf.template`): CSP
`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`,
`X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Permissions-Policy` disabling camera, microphone, geolocation and payment,
`Cross-Origin-Opener-Policy: same-origin`, body limit 64 KB. Scripts are
same-origin only.

**Edge** (Caddy, production): TLS with automatic certificates, HSTS, the
`Server` header removed, `/metrics` answers 404.

**CSRF:** `CsrfOriginMiddleware` rejects cookie-bearing `POST`, `PATCH`,
`PUT` and `DELETE` requests whose `Origin` (or `Referer`) is not `APP_URL`
or in `CORS_ORIGINS`. Requests without cookies (Bearer API clients) are not
CSRF-relevant and pass. A loopback origin (`localhost`, `127.0.0.1`,
`[::1]`) also allows its loopback aliases on the same scheme and port, so the
local stack works however it is opened. Any other host, such as a LAN IP,
must be listed in `CORS_ORIGINS`.

**Client IPs:** the API trusts exactly one proxy hop (`TRUST_PROXY=true`).
Caddy and the web container's nginx both overwrite `X-Forwarded-For`, so a
client cannot spoof its address to escape rate limits.

**Open redirects:** the `?redirect=` parameter after login accepts only
local paths (`safeRedirect` in `client/src/lib/ids.ts`).

## Secrets

- Never in the repository. `.env` files are ignored and `.env.example`
  files hold placeholders only. Gitleaks scans the full history in CI
  (`.gitleaks.toml` allowlists only reviewed false positives).
- `JWT_SECRET` must be at least 32 characters; the API refuses to start
  otherwise (Joi validation at boot).
- Production secrets belong in the server's `.env` (mode 600) and in GitHub
  Actions secrets. Images contain no secrets.

## Logging and privacy

- pino redacts `Authorization`, `Cookie` and `Set-Cookie` headers and the
  `password`, `currentPassword`, `newPassword` and `token` body fields; the
  request serializer logs only id, method and URL. Health and metrics
  requests are not logged.
- Failed e-mail deliveries log only the recipient's domain.
- Sentry (optional) runs with `sendDefaultPii: false` and strips cookies,
  auth headers and request bodies before sending.
- Expired tokens are purged every six hours, one day after expiry.

## Issues in the original (pre-v1) code addressed by v1

- `synchronize: true` on the production schema (replaced by migrations,
  [ADR 0004](adr/0004-migrations-not-synchronize.md));
- CORS open to every origin (`app.enableCors()` without options);
- a 30-day JWT stored in `localStorage`, with no refresh or revocation
  ([ADR 0002](adr/0002-cookie-sessions-with-rotating-refresh-tokens.md));
- no rate limiting and no security headers; validation only on some
  routes and without rejecting unknown properties;
- a hosted database password hard-coded in `server/src/app.module.ts`
  (see below).

## Known limitations

- **Leaked database credential in Git history.** Commit `c9c6c46` (April
  2025) added a hosted PostgreSQL (Aiven) password in plain text to
  `server/src/app.module.ts`, and it stays in the later historical commits
  of that file. The history is public on GitHub. Deleting the line or
  rewriting history does not undo the exposure: **the password must be
  rotated at the provider** (or the database deleted). Until the owner
  confirms that, treat that database as compromised. The v1 code reads all
  credentials from the environment.
- **Rate limits are in-memory** per API process. With several replicas, use
  the throttler's Redis storage.
- **Access tokens stay valid until expiry** (at most 15 minutes by default)
  after a revocation, by design of stateless JWTs.
- **`style-src 'unsafe-inline'`** remains in the web CSP for inline style
  attributes used by the chart library and toasts. Scripts are not affected.
- No MFA, no account lockout beyond rate limiting, no e-mail change flow.
- No formal compliance assessment (GDPR, SOC 2) has been performed.
