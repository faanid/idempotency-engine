import { Router } from "express";
import type { Pool } from "pg";
import { createRequestFingerprint } from "../idempotency/fingerprint.js";
import { createPayment } from "./payments.service.js";

export function createPaymentsRouter(database: Pool): Router {
  const router = Router();

  router.post("/", async (request, response, next) => {
    const key = request.get("Idempotency-Key");

    if (
      !key ||
      key.trim().length === 0 ||
      Buffer.byteLength(key, "utf8") > 255 ||
      /[\u0000-\u001f\u007f]/.test(key)
    ) {
      response.status(400).json({
        error: {
          code: "INVALID_IDEMPOTENCY_KEY",
          message: "A valid Idempotency-Key header is required."
        }
      });
      return;
    }

    if (!request.is("application/json")) {
      response.status(415).json({
        error: {
          code: "UNSUPPORTED_MEDIA_TYPE",
          message: "Content-Type must be application/json."
        }
      });
      return;
    }

    const body: unknown = request.body;

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body) ||
      !("amount" in body) ||
      !("currency" in body) ||
      Object.keys(body).some((field) => !["amount", "currency"].includes(field))
    ) {
      response.status(400).json({
        error: {
          code: "INVALID_PAYMENT_REQUEST",
          message: "The request body must contain only amount and currency."
        }
      });
      return;
    }

    const payload = body as { amount: unknown; currency: unknown };

    if (
      typeof payload.amount !== "number" ||
      !Number.isSafeInteger(payload.amount) ||
      payload.amount <= 0 ||
      typeof payload.currency !== "string" ||
      !/^[A-Z]{3}$/.test(payload.currency)
    ) {
      response.status(400).json({
        error: {
          code: "INVALID_PAYMENT_REQUEST",
          message: "Amount must be a positive safe integer and currency must be a three-letter uppercase code."
        }
      });
      return;
    }

    try {
      const requestHash = createRequestFingerprint({
        amount: payload.amount,
        currency: payload.currency
      });
      const result = await createPayment(database, {
        key,
        requestHash,
        amount: payload.amount,
        currency: payload.currency
      });

      if (result.kind === "conflict") {
        response.status(409).json({
          error: {
            code: "IDEMPOTENCY_KEY_REUSED",
            message: "The idempotency key has already been used with a different request."
          }
        });
        return;
      }

      if (result.kind === "replayed") {
        response.setHeader("Idempotency-Replayed", "true");
      }

      response.status(result.status).json(result.body);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
