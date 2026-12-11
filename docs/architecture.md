# Architecture

## 1. Purpose

Idempotency Engine is a TypeScript HTTP API that demonstrates safe handling of retried requests. The initial use case is a simulated payment-creation operation backed by PostgreSQL.

The service does not connect to a real payment provider. Its focus is request identity, durable response replay, and concurrency control.

## 2. Runtime components

- **HTTP layer:** Express receives requests and returns HTTP responses.
- **Validation layer:** validates headers and request payloads before database work begins.
- **Application layer:** coordinates payment creation and idempotency handling.
- **Persistence layer:** PostgreSQL stores payments and idempotency records.
- **Test layer:** Vitest and Supertest verify HTTP behavior and database-backed concurrency cases.

Business rules belong in the application layer. HTTP parsing and response formatting belong in the HTTP layer. SQL access belongs in the persistence layer.

## 3. Initial request contract

### Create payment

`POST /payments`

Required header:

`Idempotency-Key: <client-generated-key>`

Example body:

```json
{
  "amount": 2500,
  "currency": "USD"
}
```

- `amount` is a positive integer expressed in the smallest currency unit.
- `currency` is a three-letter currency code.
- The key identifies one logical operation within the payment-creation scope.

Initial response behavior:

| Condition | Result |
| --- | --- |
| New key and valid payload | Create a payment and return `201 Created` |
| Existing key and matching payload | Replay the stored status and response body |
| Existing key and different payload | Return `409 Conflict` |
| Missing or invalid key / payload | Return `400 Bad Request` |

The response body and validation rules will be specified in the API contract before the endpoint is implemented.

## 4. Persistence model

### payments

| Column | Purpose |
| --- | --- |
| `id` | Primary key |
| `amount` | Positive integer in the smallest currency unit |
| `currency` | Three-letter currency code |
| `created_at` | Creation timestamp |

### idempotency_records

| Column | Purpose |
| --- | --- |
| `id` | Primary key |
| `scope` | Operation identifier, initially `payments:create` |
| `key` | Client-provided idempotency key |
| `request_hash` | Hash of the normalized, validated request |
| `response_status` | HTTP status to replay |
| `response_body` | JSON response body to replay |
| `created_at` | Record creation timestamp |

A unique constraint on `(scope, key)` is the authority for duplicate-key coordination. An in-memory map is not sufficient because it cannot coordinate multiple processes or survive restarts.

The initial SQL types and constraints are defined in `database/schema.sql` and summarized in [the database schema notes](database-schema.md). Indexing and retention policies remain subject to review before production use.

## 5. Transaction and concurrency strategy

Payment creation and completion of the idempotency record must commit in the same PostgreSQL transaction.

The request flow is:

1. Validate the idempotency key and request body.
2. Normalize the validated payload and calculate a deterministic request hash.
3. Begin a database transaction.
4. Attempt to insert an idempotency record under the unique `(scope, key)` constraint.
5. If the insert succeeds, create the payment, store the response status and body in the idempotency record, and commit.
6. If the key already exists, read the committed record.
7. Compare the stored request hash with the incoming hash.
8. If the hashes match, replay the stored response. Otherwise, return `409 Conflict`.

The insert operation must use PostgreSQL conflict handling that waits for a competing uncommitted insert to resolve. If the competing transaction commits, the duplicate request reads its completed record. If it rolls back, the waiting request can claim the key and perform the operation.

This keeps the payment and its replayable result atomic: neither can be committed without the other.

## 6. Request fingerprinting

The request hash is calculated from a stable representation of the validated payload, not the raw JSON string. This prevents insignificant differences such as JSON property order from changing the request identity.

Only fields that define the operation's meaning belong in the fingerprint. The normalization rules will be covered by unit tests.

## 7. Proposed source layout

```text
src/
  app.ts
  server.ts
  config/
  routes/
  modules/
    idempotency/
    payments/
  infrastructure/
    database/
tests/
  integration/
  unit/
docs/
  architecture.md
  api-contract.md
  database-schema.md
```

The layout separates transport, business behavior, and infrastructure without introducing a framework or abstraction that the first use case does not need.

## 8. Initial non-goals

- Real payment-provider integration
- Authentication and user accounts
- Distributed cache or message broker
- Frontend application
- General-purpose middleware package
- Multi-region or cross-database coordination

These concerns remain outside the first milestone unless a tested requirement justifies expanding the scope.

## 9. Engineering decisions to validate

- Exact request validation and error response schema
- Idempotency-key format and maximum length
- Which response headers, if any, are replayed
- Record retention and cleanup policy
- Database isolation level and retry behavior for transient failures
