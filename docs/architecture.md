# Initial Architecture

## 1. Scope

The first version is a small HTTP API that simulates payment creation. Its purpose is to demonstrate idempotent request processing, not to integrate with a real payment provider.

Keeping the operation inside our own database lets us make the payment record and the idempotency result durable together.

## 2. Request contract

Endpoint: `POST /payments`

Required header:

- `Idempotency-Key`: a client-generated key identifying one logical operation.

Example request body:

```json
{
  "amount": 2500,
  "currency": "USD"
}
```

The amount is an integer in the smallest currency unit. The API will validate the input before processing it.

## 3. Expected behavior

| Situation | Expected result |
| --- | --- |
| First request with a new key | Create one payment and store the response |
| Retry with the same key and same payload | Return the stored response without creating another payment |
| Same key with a different payload | Reject the request with a conflict response |
| Two concurrent requests with the same key | At most one payment is created; both callers receive a consistent outcome |

The exact HTTP status codes and response schema will be finalized before endpoint implementation.

## 4. Persistence model

The initial schema is expected to contain:

### idempotency_records

- `id`
- `scope` — identifies the operation or endpoint using the key
- `key`
- `request_hash` — fingerprint of the validated request payload
- `response_status`
- `response_body`
- `created_at`

A database unique constraint on `(scope, key)` is the source of truth for duplicate-key coordination. Application-level checks alone are not sufficient for concurrency safety.

### payments

- `id`
- `amount`
- `currency`
- `created_at`

## 5. Transaction boundary

For the initial database-backed simulation, creating the payment and recording the idempotency result must happen in one PostgreSQL transaction.

This ensures that the system does not commit a payment without its replayable idempotency result, or commit a successful idempotency result without the payment.

Concurrent requests will be coordinated through the unique database constraint and transaction behavior, not an in-memory JavaScript map.

## 6. Request fingerprint

The server will compute a deterministic hash from the validated, normalized request payload. The same key is reusable only when the incoming request fingerprint matches the stored fingerprint.

The hash must be computed from a stable representation; raw JSON property order must not accidentally change the fingerprint.

## 7. Out of scope for the first milestone

- Real payment gateway integration
- Authentication and user accounts
- Distributed cache
- Message queues
- Frontend
- General-purpose idempotency middleware

These may be considered later only if the core behavior is correct and well tested.

## 8. Open engineering questions

Before implementation, we will make and document decisions about:

1. The exact conflict status and response body for key reuse with a different payload.
2. Whether a concurrent duplicate waits for the first transaction or receives a retryable conflict.
3. Which response headers, in addition to status and body, should be replayed.
4. Retention and cleanup policy for idempotency records.

These are deliberate design decisions, not details to hide inside the implementation.
