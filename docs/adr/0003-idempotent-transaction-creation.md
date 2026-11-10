# ADR 0003: Idempotent transaction creation through a client-generated id

- Status: Accepted
- Date: 2026-11-10

## Context

Creating a transaction is the most frequent write. A double click, a flaky
mobile connection, a timeout after the server already committed, or the
automatic retry after an access-token refresh
([ADR 0002](0002-cookie-sessions-with-rotating-refresh-tokens.md)) can all
send the same `POST` twice. In a budget app a duplicate is not cosmetic: it
doubles an expense, breaks the balance and pushes a budget over its limit.

## Decision

- The client generates a UUID `clientId` once per new transaction (when the
  create dialog opens) and reuses it for every retry of that submission.
- `transactions.client_id` is `NOT NULL` with a unique constraint
  `UQ_transactions_user_client (user_id, client_id)`, so keys are scoped
  per user.
- `TransactionsService.create` inserts with
  `ON CONFLICT DO NOTHING ... RETURNING id`, then reads the row by
  `(user_id, client_id)`:
  - a row was inserted → `201 Created`;
  - nothing was inserted and the stored row has the same `type`,
    `amountCents` and `occurredOn` → `200 OK` with the stored row (a
    replay);
  - nothing was inserted and those fields differ → `409 Conflict`
    ("clientId was already used for a different transaction"), because
    reusing a key for different money is a client bug, not a retry.
- `clientId` is immutable: `PATCH` does not accept it.

## Consequences

- Retries are safe under concurrency without application locks: the unique
  constraint decides which request inserts.
- Clients must keep the `clientId` until the server confirms; a new
  transaction needs a new id.
- Title, note and category are not part of the replay comparison, so a
  retry that only changed those fields returns the original row unchanged.
  Edits go through `PATCH`.
- Covered by API tests (replay returns 200 without a duplicate, different
  payload returns 409, keys are scoped per user).

## Alternatives

- **`Idempotency-Key` header with a separate key store.** More general, but
  needs an extra table, expiry and response caching for a single endpoint.
- **Client-side debouncing only.** Does not cover network retries or a
  response lost after commit.
- **Detecting duplicates by content (same title, amount, date).** Rejected:
  two identical coffees on the same day are legitimate.
