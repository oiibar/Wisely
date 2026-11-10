# ADR 0002: HttpOnly cookie sessions with short JWTs and rotating refresh tokens

- Status: Accepted
- Date: 2026-11-10

## Context

The original app issued a JWT valid for 30 days and kept it in
`localStorage` (`client/src/helpers/localstorage.helper.ts`), readable by
any injected script, with no refresh and no server-side logout.
Requirements: XSS must not be able to read the session, sessions must be
revocable (logout everywhere, password change, reset), and a user filling
in a transaction must not lose it because a token expired mid-session.

## Decision

- Access token: 15-minute HS256 JWT in the `wsl_access` cookie.
- Refresh token: 32 random bytes in the `wsl_refresh` cookie, stored only as a
  SHA-256 hash in `auth_tokens`, 30 days by default.
- Both cookies are `HttpOnly`, `SameSite=Lax` and `Secure` in production.
  The access cookie has `Path=/`; the refresh cookie has
  `Path=/api/v1/auth`, so it is only sent to refresh and logout. Tokens
  never appear in response bodies.
- Each refresh consumes the token with a conditional update
  (`used_at IS NULL`) and issues a new pair. Presenting an already-consumed
  token revokes every refresh token of that user.
- The client refreshes transparently on `401`, with one shared refresh for
  concurrent requests, then retries the original request.
- A `Bearer` header is also accepted, for API clients, Swagger and load tests.

## Consequences

- Requests are authenticated without a database lookup. Revocation takes
  effect within one access-token lifetime, 15 minutes at most.
- Cookie auth needs CSRF protection: `SameSite=Lax` plus an Origin/Referer
  allow-list check on cookie-bearing writes (`CsrfOriginMiddleware`).
- The browser must reach the API on the same origin
  ([ADR 0005](0005-same-origin-routing.md)).
- Retried writes after a refresh must be safe; for transactions this is
  guaranteed by [ADR 0003](0003-idempotent-transaction-creation.md).

## Alternatives

- **Server-side session table, looked up per request.** Simpler revocation
  but a database read on every request, including the dashboard's several
  report reads per page view.
- **Long-lived JWT in `localStorage`.** Readable by XSS and not revocable.
