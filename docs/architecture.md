# Architecture

## 1. Purpose

Idempotency Engine demonstrates safe handling of retried HTTP requests. Its simulated payment API uses PostgreSQL for durable request coordination and response replay. A React playground exercises the real API and exposes the results.

The service does not connect to a real payment provider.

## 2. Runtime components

- **HTTP layer:** Express receives requests and returns responses.
- **Validation layer:** validates idempotency keys and payment payloads before database work begins.
- **Application layer:** coordinates payment creation and idempotency handling.
- **Persistence layer:** PostgreSQL stores payments and idempotency records.
- **Frontend:** React and TypeScript provide scenario controls, request history, and session metrics.
- **Web server:** Nginx serves the production frontend build and proxies API requests to Express.
- **Test layer:** Vitest and Supertest verify HTTP behavior against PostgreSQL.

The frontend is a simulator, not the source of idempotency guarantees. All duplicate prevention is enforced by the backend and database.

## 3. Request lifecycle

1. The browser sends `POST /payments` with an `Idempotency-Key` and JSON payload.
2. Express validates the key, content type, and payload.
3. The application calculates a deterministic SHA-256 fingerprint from the validated amount and currency.
4. A PostgreSQL transaction attempts to reserve the key under the unique `(scope, key)` constraint.
5. The transaction either creates the payment and stores the replay response, or reads the existing record.
6. Matching payloads receive the stored response; mismatched payloads receive `409 Conflict`.

Payment creation and completion of the idempotency record commit atomically.

## 4. Concurrency strategy

The unique database constraint is the authority for duplicate-key coordination. An in-memory map cannot coordinate multiple processes or survive restarts.

The reservation uses PostgreSQL conflict handling that waits for a competing uncommitted insert to resolve. If that transaction commits, the competing request reads its completed record. If it rolls back, the waiting request can reserve the key and continue.

## 5. Frontend and API connection

The React application lives in `web/`. During local development, Vite proxies browser requests from `/api/*` to the Express server on port 3000 and strips the `/api` prefix. This avoids enabling broad cross-origin access on the API.

In the containerized stack, Nginx serves the static Vite build and routes `/api/*` to the API container. The API is also exposed on port 3000 for direct local testing.

The playground supports:
- A single payment request
- Two concurrent calls using the same key
- Manual retries
- A simulated lost response followed by a retry
- Reusing a key with a different payload
- A batch of ten concurrent requests

The lost-response scenario intentionally discards the response after the server has completed processing. It does not abort the network request before the server commits.

## 6. Container startup

Docker Compose starts PostgreSQL and waits for its health check before starting the API. The API applies the database migration during startup and exposes a readiness endpoint. The frontend container starts after the API is healthy.

PostgreSQL data is stored in a named volume, so it remains available when containers are recreated. Removing the volume is an explicit destructive operation.

## 7. Non-goals and remaining production concerns

- Real payment-provider integration
- Authentication and user accounts
- Distributed cache or message broker
- Idempotency-record retention and cleanup
- Multi-region or cross-database coordination
- Production secrets management, TLS termination, and external observability

These concerns require separate design and testing before production use.
