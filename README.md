# Idempotency Engine

A TypeScript API service that demonstrates reliable request processing through idempotency keys, persistent response replay, and concurrency-safe duplicate prevention.

## Problem

HTTP clients may retry a request when a response is delayed or lost. For operations that create resources or trigger side effects, processing the same logical request more than once can cause duplicate results.

This project explores how an API can recognize retries and return the original result instead of repeating the operation.

## Initial scope

The first milestone will implement a simulated payment endpoint:

- Accept `POST /payments` with an `Idempotency-Key` header.
- Persist idempotency records in PostgreSQL.
- Return the original status and response body for a completed retry with the same key and payload.
- Reject reuse of the same key with a different payload.
- Prevent concurrent requests with the same key from creating duplicate payments.
- Verify the behavior with automated integration tests.

No real payment provider or frontend is involved.

## Planned stack

- TypeScript
- Node.js and Express
- PostgreSQL
- Vitest and Supertest
- Docker Compose

## Development status

< escape >This project is under active development. The design and implementation will evolve as each milestone is completed and tested.</ escape >

See [the architecture notes](docs/architecture.md) for the initial request contract and design decisions.
