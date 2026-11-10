# Auth sequences

## Login

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as PostgreSQL
  B->>A: POST /api/v1/auth/login {email, password}
  Note over A: auth throttle bucket (10/min/IP)
  A->>D: SELECT user (with password_hash) by email
  alt unknown e-mail
    A->>A: argon2.verify(dummy hash) to equalise timing
    A-->>B: 401 "Email or password is incorrect"
  else wrong password
    A-->>B: 401 "Email or password is incorrect"
  else ok
    A->>D: INSERT auth_tokens (refresh, sha256(token), expires_at, user_agent, ip)
    A-->>B: 200 {user, accessTokenExpiresIn}<br/>Set-Cookie wsl_access (JWT 15m, Path=/)<br/>Set-Cookie wsl_refresh (opaque 30d, Path=/api/v1/auth)
  end
```

## Expired access token: refresh with rotation

```mermaid
sequenceDiagram
  participant B as Browser (RTK Query)
  participant A as API
  participant D as PostgreSQL
  B->>A: GET /api/v1/reports/summary (expired wsl_access)
  A-->>B: 401
  Note over B: one shared refresh for all concurrent 401s
  B->>A: POST /api/v1/auth/refresh (wsl_refresh)
  A->>D: find active refresh token by hash
  alt active token found
    A->>D: UPDATE used_at WHERE id AND used_at IS NULL
    A->>D: INSERT new refresh token
    A-->>B: 200 + new cookies
    B->>A: retry GET /api/v1/reports/summary
    A-->>B: 200
  else token already used (reuse = likely theft)
    A->>D: revoke every refresh token of the user
    A-->>B: 401 + cookies cleared
    Note over B: user is anonymous, guard redirects to /login
  end
```

## E-mail verification

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as PostgreSQL
  participant M as SMTP (Mailpit locally)
  B->>A: POST /auth/signup {email, username, password}
  A->>D: INSERT users; revoke older verification tokens;<br/>INSERT auth_tokens (email_verification, 24h)
  A->>M: e-mail with APP_URL/verify-email?token=...
  A-->>B: 201 + session cookies
  Note over B: user opens the link; the page POSTs the token<br/>(a GET from a link preview does not consume it)
  B->>A: POST /auth/verify-email {token}
  A->>D: BEGIN; consume token (used_at IS NULL);<br/>SET users.email_verified_at = now(); COMMIT
  A-->>B: 204
```

## Password reset

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as PostgreSQL
  participant M as SMTP
  B->>A: POST /auth/password/forgot {email}
  opt account exists
    A->>D: revoke older reset tokens, INSERT new (1h)
    A->>M: e-mail with APP_URL/reset-password?token=...
  end
  A-->>B: 202 (same answer whether or not the account exists)
  B->>A: POST /auth/password/reset {token, password}
  A->>D: BEGIN; consume token; set new hash and email_verified_at if null;<br/>revoke all refresh tokens; COMMIT
  A-->>B: 204
```

## Cross-site write blocked

```mermaid
sequenceDiagram
  participant E as evil.example page
  participant B as Browser
  participant A as API
  E->>B: form POST to /api/v1/transactions
  Note over B: SameSite=Lax: cookies normally not sent cross-site
  B->>A: POST with Origin: https://evil.example (+ cookie, older browsers)
  A-->>B: 403 Cross-site request blocked (CsrfOriginMiddleware)
```
