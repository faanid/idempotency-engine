# Idempotency Engine

A full-stack learning project demonstrating reliable API request processing through idempotency keys, persistent response replay, and concurrency-safe duplicate prevention.

The backend is a TypeScript/Express API backed by PostgreSQL. The React playground sends real requests to that API and makes retries, concurrent calls, response replay, and payload conflicts observable.

## What it demonstrates

- Create a simulated payment through `POST /payments`.
- Persist idempotency records and payment results in PostgreSQL.
- Replay the original response for the same key and payload.
- Reject reuse of a key with a different payload using `409 Conflict`.
- Coordinate concurrent requests through a PostgreSQL unique constraint and transaction.
- Explore these behaviors through an interactive React dashboard.

No real payment provider is connected.

## Stack

- **Backend:** Node.js 22+, TypeScript, Express 5, PostgreSQL 16
- **Frontend:** React 19, TypeScript, Vite 8
- **Testing:** Vitest, Supertest, PostgreSQL integration tests
- **Local infrastructure:** Docker Compose
- **CI:** GitHub Actions for backend integration tests and frontend production build

## Project structure

```text
database/
  schema.sql
docs/
  architecture.md
  api-contract.md
  database-schema.md
src/
  infrastructure/database/
  modules/idempotency/
  modules/payments/
  routes/
  app.ts
  server.ts
tests/
  payments.integration.test.ts
web/
  src/
    api.ts
    App.tsx
    main.tsx
    styles.css
  index.html
  package.json
  vite.config.ts
```

## Getting started

Requirements: Node.js 22+ and Docker Compose.

### 1. Start PostgreSQL

```bash
cp .env.example .env
docker compose up -d
```

### 2. Start the backend

From the repository root:

```bash
npm install
npm run dev
```

The API listens on `http://localhost:3000`. The readiness endpoint is `GET /health/ready`.

### 3. Start the playground

In a second terminal:

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to the local backend, so the browser and API can communicate without adding permissive CORS settings to the server.

For a production deployment, route the frontend's `/api` path to the backend through the hosting platform's reverse proxy.

## Playground scenarios

| Scenario | Expected behavior |
| --- | --- |
| Send request | Creates one payment and stores its response |
| Double click | Concurrent same-key calls resolve to one payment |
| Retry request | Replays the stored response |
| Lost response | Simulator discards a successful response, then a retry can recover it |
| Payload mismatch | Same key with a changed amount returns `409` |
| 10 concurrent requests | All successful responses reference one payment |

Use a fresh key when you want to observe a first-time operation. Reuse the same key to explore retries and replay.

## Backend tests

With PostgreSQL running and `DATABASE_URL` configured:

```bash
npm run db:migrate
npm test
npm run build
```

The integration suite verifies replay, payload mismatch, distinct keys, concurrent requests, persistence across independent database pools, rollback, request validation, and health endpoints.

## Documentation

- [Architecture](docs/architecture.md)
- [API contract](docs/api-contract.md)
- [Database schema](docs/database-schema.md)
