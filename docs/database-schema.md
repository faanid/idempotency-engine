# Database Schema

PostgreSQL is the durable coordination and storage layer for the initial implementation.

## Tables

### `payments`

Stores each successfully created simulated payment.

- `id`: UUID primary key.
- `amount`: positive integer represented as `BIGINT`, in the smallest currency unit.
- `currency`: three-character currency code.
- `created_at`: timestamp with time zone.

### `idempotency_records`

Stores the request fingerprint and the response required for replay.

- `id`: UUID primary key.
- `scope`: operation identifier, initially `payments:create`.
- `key`: client-provided idempotency key.
- `request_hash`: SHA-256 hex digest of the normalized request.
- `response_status`: HTTP status saved for replay.
- `response_body`: JSON response saved for replay.
- `created_at`: timestamp with time zone.

The unique constraint on `(scope, key)` prevents two transactions from successfully claiming the same logical operation.

## Transaction invariant

The idempotency record is first reserved and then completed inside the same transaction that inserts the payment. The transaction commits only after both the payment and replay response have been written.

A reservation that cannot be completed must roll back. The SQL check constraint keeps the two response columns consistent (both null or both populated); the application transaction is responsible for ensuring both are populated before commit. An incomplete record must never be committed.

## Initial schema file

The initial DDL is maintained in [`database/schema.sql`](../database/schema.sql).

Retention, cleanup scheduling, and production indexing strategy are not part of the first milestone.
