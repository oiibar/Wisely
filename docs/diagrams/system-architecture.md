# System architecture

```mermaid
flowchart LR
  User((User's browser))

  subgraph Edge
    Caddy["Caddy (production only)<br/>TLS, HSTS, routing"]
    Nginx["nginx in web image :8080<br/>SPA files, CSP, /api proxy"]
  end

  subgraph API["NestJS API :4000"]
    MW["pino request id → Helmet → CORS →<br/>CSRF origin check → throttler → JWT guard"]
    Auth[auth]
    Users[users]
    Categories[categories]
    Transactions["transactions<br/>idempotent create, CSV export"]
    Budgets["budgets<br/>spent via SQL SUM"]
    Reports["reports<br/>summary, monthly (GROUP BY)"]
    Health[health]
    Metrics["metrics /metrics"]
    Mail[mail]
  end

  DB[("PostgreSQL 17<br/>users · categories · transactions ·<br/>budgets · auth_tokens")]
  SMTP["SMTP<br/>(Mailpit locally)"]
  Sentry["Sentry<br/>(optional)"]
  Prom["Prometheus scraper<br/>(private network, not set up)"]

  User -- HTTPS --> Caddy
  Caddy -- "/api/*" --> MW
  Caddy -- "everything else" --> Nginx
  User -. "local: http://localhost:3200" .-> Nginx
  Nginx -. "/api/* (local)" .-> MW
  MW --> Auth & Users & Categories & Transactions & Budgets & Reports & Health
  Transactions -- "assertOwned" --> Categories
  Budgets -- "assertOwned" --> Categories
  Auth --> Users
  Auth --> DB
  Users --> DB
  Categories --> DB
  Transactions --> DB
  Budgets --> DB
  Reports --> DB
  Health --> DB
  Auth --> Mail --> SMTP
  API -. "5xx errors" .-> Sentry
  Prom -. scrape .-> Metrics
```

## Client structure

```mermaid
flowchart TB
  Router["React Router<br/>public, guest-only and RequireAuth routes"]
  Pages["Pages: Landing, auth pages, Dashboard,<br/>Transactions, Categories, Budgets, Account, 404"]
  RTKQ["RTK Query api<br/>tags: Me, Categories, Transactions,<br/>Budgets, Reports"]
  Base["baseQueryWithRefresh<br/>401 → one shared refresh → retry"]
  Prefs["preferences<br/>localStorage (UI only)"]
  Charts["Recharts<br/>(dashboard charts)"]

  Router --> Pages
  Pages --> RTKQ --> Base -- "fetch /api/v1 (same origin, cookies)" --> API[(API)]
  Pages --> Charts
  Pages --> Prefs
```
