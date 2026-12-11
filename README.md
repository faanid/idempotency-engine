# Idempotency Engine

A TypeScript API service that demonstrates reliable request processing through idempotency keys, persistent response replay, and concurrency-safe duplicate prevention.

## Problem

HTTP clients may retry a request when a response is delayed or lost. For operations that create resources or trigger side effects, processing the same logical request more than once can cause duplicate results.

This project explores how an API can recognize retries and return the original result instead of repeating the operation.

## Initial scope

The first milestone implements a simulated payment endpoint:

- Accept `POST /payments` with an `Idempotency-Key` header.
- Persist idempotency records in PostgreSQL.
- Return the original status and response body for a completed retry with the same key and payload.
- Reject reuse of the same key with a different payload.
- Prevent concurrent requests with the same key from creating duplicate payments.
- Verify behavior with automated integration tests.

No real payment provider or frontend is involved.

## Stack

- TypeScript
- Node.js and Express
- PostgreSQL
- Vitest and Supertest
- Docker Compose

## Project structure

```text
database/
  schema.sql
docs/
  architecture.md
  api-contract.md
  database-schema.md
src/
  app.ts
  server.ts
  routes/
    health.routes.ts
```

## Getting started

Requirements: Node.js 22+ and Docker Compose.

```bash
cp .env.example .env
npm install
docker compose up -d
npm run dev
```

The initial health endpoint is available at `GET http://localhost:3000/health`.

The database schema is provided in `database/schema.sql`. Database connection and migration execution are the next implementation steps.

## Development status

The initial architecture, API contract, database schema, local PostgreSQL service, and minimal HTTP application scaffold are in place. Payment processing and idempotency behavior are not implemented yet.

- [Architecture](docs/architecture.md)
- [API contract](docs/api-contract.md)
- [Database schema](docs/database-schema.md)
