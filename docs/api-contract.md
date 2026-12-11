# API Contract

## Create payment

`POST /payments`

### Headers

| Header | Required | Description |
| --- | --- | --- |
| `Content-Type` | Yes | Must be `application/json` |
| `Idempotency-Key` | Yes | Identifies one logical payment-creation request |

### Request body

```json
{
  "amount": 2500,
  "currency": "USD"
}
```

- `amount`: positive integer in the smallest currency unit.
- `currency`: three-letter currency code.
- Unknown fields are rejected in the initial contract.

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

A retry using the same key and equivalent normalized payload receives the original status and response body. It does not create another payment.

### Conflict response

Reusing a key with a different normalized payload returns `409 Conflict`.

```json
{
  "error": {
    "code": "IDEMPOTENCY_KEY_REUSED",
    "message": "The idempotency key has already been used with a different request."
  }
}
```

### Validation response

A missing key, malformed JSON, or invalid payload returns `400 Bad Request`. The exact validation error shape will be finalized with the validation implementation.

## Health check

`GET /health`

Returns `200 OK` when the HTTP process is running:

```json
{
  "status": "ok"
}
```

The health check does not yet verify database connectivity.

## Contract notes

- The initial idempotency scope is `payments:create`.
- Key length and allowed characters will be finalized before implementation.
- Only the response status and JSON body are replayed in the first version. Header replay is intentionally deferred.
