# ADR 0005: Same-origin routing of `/api`

- Status: Accepted
- Date: 2026-11-10

## Context

Sessions are HttpOnly cookies ([ADR 0002](0002-cookie-sessions-with-rotating-refresh-tokens.md)).
Cross-origin cookies need `SameSite=None`, which weakens CSRF protection and
is increasingly blocked by browsers as third-party cookies. Cross-origin calls
also need CORS preflights on every write. The original client called the
API on another origin (`http://localhost:10000/api` through axios), and the
API allowed every origin.

## Decision

The browser only ever talks to one origin, and `/api/*` is routed to the API
behind it:

| Environment | Router |
|---|---|
| `npm run dev` | Vite dev server (port 3200) proxies `/api` to `localhost:4200`. |
| Docker Compose (local) | nginx in the web image proxies `/api/` to `api:4000`. |
| Production (prepared) | Caddy routes `/api/*` straight to `api:4000` and everything else to the web container. |

The client uses relative URLs (`/api/v1`). nginx and Caddy overwrite
`X-Forwarded-For` with the real client address, so the API trusts exactly one
proxy hop. Both edges return `404` for `/metrics`. Both are configured not to
buffer the streamed CSV export.

## Consequences

- Cookies are first-party with `SameSite=Lax`; the browser path needs no CORS.
- The same build runs in every environment; there is no API URL baked into the
  bundle.
- nginx also sets the CSP and security headers for the SPA, so they are the
  same locally and in production. Caddy adds HSTS.

## Alternatives

- **API on a subdomain (`api.example.com`).** Works with `SameSite=Lax` on a
  shared registrable domain, but needs CORS with credentials and a
  build-time API URL.
- **API on a different site.** Requires `SameSite=None` cookies.
