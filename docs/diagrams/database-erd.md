# Database ERD

Source of truth: `server/src/database/migrations/1762800000000-InitialSchema.ts`.
Details and rationale: [database.md](../database.md).

```mermaid
erDiagram
  users ||--o{ categories : "owns (ON DELETE CASCADE)"
  users ||--o{ transactions : "records (ON DELETE CASCADE)"
  users ||--o{ budgets : "sets (ON DELETE CASCADE)"
  users ||--o{ auth_tokens : "owns (ON DELETE CASCADE)"
  categories |o--o{ transactions : "groups (FK (category_id, user_id), ON DELETE SET NULL category_id)"
  categories ||--o{ budgets : "limits (FK (category_id, user_id), ON DELETE CASCADE)"

  users {
    uuid id PK
    varchar(254) email UK "lower-case only"
    varchar(20) username "3-20 chars"
    varchar(255) password_hash "Argon2id"
    char(3) currency "default USD, 3 upper-case letters"
    timestamptz email_verified_at "nullable"
    timestamptz created_at
    timestamptz updated_at
  }

  categories {
    uuid id PK
    uuid user_id FK
    varchar(40) name "1-40 chars, UQ (user_id, lower(name))"
    timestamptz created_at
    timestamptz updated_at
  }

  transactions {
    uuid id PK
    uuid user_id FK
    uuid client_id "UQ (user_id, client_id)"
    uuid category_id FK "nullable = uncategorised"
    transaction_type type "income | expense"
    varchar(100) title "1-100 chars"
    integer amount_cents "1..1000000000"
    date occurred_on
    varchar(500) note "nullable"
    timestamptz created_at
    timestamptz updated_at
  }

  budgets {
    uuid id PK
    uuid user_id FK
    uuid category_id FK
    date month "first day of month"
    integer limit_cents "1..1000000000"
    timestamptz created_at
    timestamptz updated_at
  }

  auth_tokens {
    uuid id PK
    uuid user_id FK
    auth_token_type type "refresh | email_verification | password_reset"
    char(64) token_hash UK "SHA-256"
    timestamptz expires_at
    timestamptz used_at "nullable"
    timestamptz revoked_at "nullable"
    varchar(255) user_agent "nullable"
    varchar(45) ip "nullable"
    timestamptz created_at
  }
```

Unique constraints: `UQ_users_email`, `UQ_categories_id_user (id, user_id)`
(target of the composite FKs), `UQ_categories_user_name (user_id, lower(name))`,
`UQ_transactions_user_client (user_id, client_id)`,
`UQ_budgets_category_month (user_id, category_id, month)`, `UQ_auth_tokens_hash`.

Indexes: `IDX_transactions_user_date (user_id, occurred_on DESC, id DESC)`,
`IDX_transactions_category_date (category_id, occurred_on) WHERE category_id IS NOT NULL`,
`IDX_budgets_user_month (user_id, month)`, `IDX_budgets_category (category_id)`,
`IDX_auth_tokens_user_type (user_id, type)`, `IDX_auth_tokens_expires (expires_at)`.
