# API Contract

## Create payment

`POST /payments`

### Headers

| Header | Required | Description |
| --- | --- | --- |
| `Content-Type` | Yes | Must be `application/json` |
| `Idempotency-Key` | Yes | Identifies one logical payment-creation request; maximum 255 UTF-8 bytes |

### Request body

```json
{
  "amount": 2500,
  "currency": "USD"
}
```

- `amount`: positive safe integer in the smallest currency unit.
- `currency`: three-letter uppercase currency code.
- Unknown fields are rejected.

### Success response

First successful request: `201 Created`.

```json
{
  "id": "payment-uuid",
  "amount": 2500,
  "currency": "USD",
  "createdAt": "2026-12-11T12:00:00.000Z"
}
```

A retry using the same key and payload receives the original status and response body. The response includes `Idempotency-Replayed: true`. It does not create another payment.

### Conflict response

Reusing a key with a different payload returns `409 Conflict`.

```json
{
  "error": {
    "code": "IDEMPOTENCY_KEY_REUSED",
    "message": "The idempotency key has already been used with a different request."
  }
}
```

### Validation and errors

- Missing, blank, oversized, or invalid idempotency keys return `400`.
- Invalid JSON and invalid payment payloads return `400`.
- A non-JSON content type returns `415`.
- Unknown routes return `404`.
- Unexpected server errors return `500`.

## Health

### Liveness

`GET /health`

Returns `200 OK` when the HTTP process is running:

```json
{ "status": "ok" }
```

### Readiness

`GET /health/ready`

Runs a database connectivity check. Returns `200` with `{"status":"ready"}` when PostgreSQL is reachable, otherwise `503` with `{"status":"not_ready"}`.

## Contract notes

- The initial idempotency scope is `payments:create`.
- The request fingerprint is calculated from the validated amount and currency.
- The response status and JSON body are replayed. Other response headers are not persisted.
- Idempotency records currently have no automatic expiration or cleanup policy.
