import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { Pool } from "pg";
import { createApp } from "../src/app.js";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must be set to run integration tests.");
}

const database = new Pool({ connectionString: databaseUrl });
const app = createApp(database);

beforeAll(async () => {
  await database.query("SELECT 1");
});

beforeEach(async () => {
  await database.query("TRUNCATE idempotency_records, payments");
});

afterAll(async () => {
  await database.end();
});

describe("POST /payments", () => {
  it("creates a payment and replays the original response for the same key and payload", async () => {
    const payload = { amount: 2500, currency: "USD" };

    const first = await request(app)
      .post("/payments")
      .set("Idempotency-Key", "payment-replay-1")
      .send(payload);

    const retry = await request(app)
      .post("/payments")
      .set("Idempotency-Key", "payment-replay-1")
      .send(payload);

    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(retry.body).toEqual(first.body);
    expect(retry.headers["idempotency-replayed"]).toBe("true");

    const payments = await database.query("SELECT id FROM payments");
    expect(payments.rowCount).toBe(1);
  });

  it("rejects a different payload for an existing key", async () => {
    await request(app)
      .post("/payments")
      .set("Idempotency-Key", "payment-conflict-1")
      .send({ amount: 2500, currency: "USD" })
      .expect(201);

    const conflict = await request(app)
      .post("/payments")
      .set("Idempotency-Key", "payment-conflict-1")
      .send({ amount: 3000, currency: "USD" });

    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");

    const payments = await database.query("SELECT id FROM payments");
    expect(payments.rowCount).toBe(1);
  });

  it("creates separate payments for different keys with the same payload", async () => {
    const payload = { amount: 2500, currency: "USD" };

    const first = await request(app)
      .post("/payments")
      .set("Idempotency-Key", "payment-distinct-1")
      .send(payload);
    const second = await request(app)
      .post("/payments")
      .set("Idempotency-Key", "payment-distinct-2")
      .send(payload);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.id).not.toBe(first.body.id);

    const payments = await database.query("SELECT id FROM payments");
    expect(payments.rowCount).toBe(2);
  });

  it("creates only one payment for concurrent requests using the same key", async () => {
    const payload = { amount: 9900, currency: "EUR" };
    const responses = await Promise.all(
      Array.from({ length: 50 }, () =>
        request(app)
          .post("/payments")
          .set("Idempotency-Key", "payment-concurrent-1")
          .send(payload)
      )
    );

    expect(responses.every((response) => response.status === 201)).toBe(true);
    expect(new Set(responses.map((response) => response.body.id)).size).toBe(1);

    const payments = await database.query("SELECT id FROM payments");
    expect(payments.rowCount).toBe(1);
  });

  it("persists replay data across independent database pools", async () => {
    const payload = { amount: 1200, currency: "GBP" };
    const first = await request(app)
      .post("/payments")
      .set("Idempotency-Key", "payment-restart-1")
      .send(payload);

    const restartedDatabase = new Pool({ connectionString: databaseUrl });

    try {
      const restartedApp = createApp(restartedDatabase);
      const retry = await request(restartedApp)
        .post("/payments")
        .set("Idempotency-Key", "payment-restart-1")
        .send(payload);

      expect(retry.status).toBe(201);
      expect(retry.body).toEqual(first.body);
      expect(retry.headers["idempotency-replayed"]).toBe("true");
    } finally {
      await restartedDatabase.end();
    }

    const payments = await database.query("SELECT id FROM payments");
    expect(payments.rowCount).toBe(1);
  });

  it("rolls back the key reservation when payment creation fails", async () => {
    await database.query(`
      CREATE OR REPLACE FUNCTION reject_test_payment()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'test payment failure';
      END;
      $$ LANGUAGE plpgsql
    `);
    await database.query(`
      CREATE TRIGGER reject_test_payment_trigger
      BEFORE INSERT ON payments
      FOR EACH ROW EXECUTE FUNCTION reject_test_payment()
    `);

    let failed;

    try {
      failed = await request(app)
        .post("/payments")
        .set("Idempotency-Key", "payment-rollback-1")
        .send({ amount: 1800, currency: "USD" });
    } finally {
      await database.query("DROP TRIGGER IF EXISTS reject_test_payment_trigger ON payments");
      await database.query("DROP FUNCTION IF EXISTS reject_test_payment()");
    }

    expect(failed.status).toBe(500);

    const retry = await request(app)
      .post("/payments")
      .set("Idempotency-Key", "payment-rollback-1")
      .send({ amount: 1800, currency: "USD" });

    expect(retry.status).toBe(201);
    const records = await database.query(
      "SELECT id FROM idempotency_records WHERE scope = $1 AND key = $2",
      ["payments:create", "payment-rollback-1"]
    );
    expect(records.rowCount).toBe(1);
  });
});

describe("request validation and health", () => {
  it("rejects a missing idempotency key", async () => {
    const response = await request(app)
      .post("/payments")
      .send({ amount: 100, currency: "USD" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_IDEMPOTENCY_KEY");
  });

  it("rejects invalid payment payloads", async () => {
    const response = await request(app)
      .post("/payments")
      .set("Idempotency-Key", "payment-invalid-1")
      .send({ amount: 0, currency: "USD" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_PAYMENT_REQUEST");
  });

  it("exposes liveness and database readiness separately", async () => {
    await request(app).get("/health").expect(200, { status: "ok" });
    await request(app).get("/health/ready").expect(200, { status: "ready" });
  });
});
