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
- Run the complete stack as containers with Docker Compose.

No real payment provider is connected.

## Stack

- **Backend:** Node.js 22+, TypeScript, Express 5, PostgreSQL 16
- **Frontend:** React 19, TypeScript, Vite 8, Nginx
- **Testing:** Vitest, Supertest, PostgreSQL integration tests
- **Infrastructure:** Docker, Docker Compose
- **CI:** GitHub Actions for backend integration tests, frontend production build, and container image builds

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
  Dockerfile
  nginx.conf
Dockerfile
docker-compose.yml
```

## Run the complete application

Requirements: Docker Engine and Docker Compose v2.

From the repository root:

```bash
docker compose up --build -d
```

Open the playground at [http://localhost:8080](http://localhost:8080).

The API is also available directly at [http://localhost:3000](http://localhost:3000), and its readiness endpoint is [http://localhost:3000/health/ready](http://localhost:3000/health/ready).

Docker Compose starts PostgreSQL first, waits for its health check, starts the API and applies the database migration, then starts the Nginx frontend after the API becomes ready. Nginx serves the React build and proxies `/api/*` requests to the backend.

Useful commands:

```bash
docker compose ps
docker compose logs -f api
docker compose logs -f web
docker compose down
```

The PostgreSQL data is stored in the `postgres_data` named volume and survives container recreation. To remove the database volume and all stored demo data as well:

```bash
docker compose down -v
```

## Run in development mode

Requirements: Node.js 22+ and Docker Compose v2.

Start only PostgreSQL:

```bash
cp .env.example .env
docker compose up -d postgres
```

Start the backend from the repository root:

```bash
npm install
npm run dev
```

Start the frontend in a second terminal:

```bash
cd web
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies browser requests from `/api` to the backend on port 3000.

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
