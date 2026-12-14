import type { Pool } from "pg";

interface CreatePaymentInput {
  key: string;
  requestHash: string;
  amount: number;
  currency: string;
}

interface PaymentResponse {
  id: string;
  amount: number;
  currency: string;
  createdAt: string;
}

type CreatePaymentResult =
  | { kind: "created"; status: 201; body: PaymentResponse }
  | { kind: "replayed"; status: number; body: PaymentResponse }
  | { kind: "conflict" };

const IDEMPOTENCY_SCOPE = "payments:create";

export async function createPayment(
  database: Pool,
  input: CreatePaymentInput
): Promise<CreatePaymentResult> {
  const client = await database.connect();

  try {
    await client.query("BEGIN");

    const reservation = await client.query<{ id: string }>(
      `INSERT INTO idempotency_records (scope, key, request_hash)
       VALUES ($1, $2, $3)
       ON CONFLICT (scope, key) DO NOTHING
       RETURNING id`,
      [IDEMPOTENCY_SCOPE, input.key, input.requestHash]
    );

    if (reservation.rowCount === 0) {
      const existing = await client.query<{
        request_hash: string;
        response_status: number | null;
        response_body: PaymentResponse | null;
      }>(
        `SELECT request_hash, response_status, response_body
         FROM idempotency_records
         WHERE scope = $1 AND key = $2`,
        [IDEMPOTENCY_SCOPE, input.key]
      );

      const record = existing.rows[0];

      if (!record) {
        throw new Error("Idempotency record disappeared after a conflicting insert.");
      }

      if (record.request_hash !== input.requestHash) {
        await client.query("ROLLBACK");
        return { kind: "conflict" };
      }

      if (record.response_status === null || record.response_body === null) {
        throw new Error("A committed idempotency record is missing its response.");
      }

      await client.query("COMMIT");
      return {
        kind: "replayed",
        status: record.response_status,
        body: record.response_body
      };
    }

    const payment = await client.query<{
      id: string;
      amount: string;
      currency: string;
      created_at: Date;
    }>(
      `INSERT INTO payments (amount, currency)
       VALUES ($1, $2)
       RETURNING id, amount, currency, created_at`,
      [input.amount, input.currency]
    );

    const row = payment.rows[0];
    const body: PaymentResponse = {
      id: row.id,
      amount: Number(row.amount),
      currency: row.currency,
      createdAt: row.created_at.toISOString()
    };

    await client.query(
      `UPDATE idempotency_records
       SET response_status = $1, response_body = $2::jsonb
       WHERE id = $3`,
      [201, JSON.stringify(body), reservation.rows[0].id]
    );

    await client.query("COMMIT");
    return { kind: "created", status: 201, body };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve the original transaction error.
    }
    throw error;
  } finally {
    client.release();
  }
}
