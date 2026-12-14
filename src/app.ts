import express, { type ErrorRequestHandler } from "express";
import type { Pool } from "pg";
import { pool } from "./infrastructure/database/pool.js";
import { createPaymentsRouter } from "./modules/payments/payments.routes.js";
import { createHealthRouter } from "./routes/health.routes.js";

export function createApp(database: Pool = pool) {
  const app = express();

  app.use(express.json({ limit: "100kb" }));
  app.use("/health", createHealthRouter(database));
  app.use("/payments", createPaymentsRouter(database));

  app.use((_request, response) => {
    response.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "The requested resource was not found."
      }
    });
  });

  const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    if (
      typeof error === "object" &&
      error !== null &&
      "type" in error &&
      error.type === "entity.parse.failed"
    ) {
      response.status(400).json({
        error: {
          code: "INVALID_JSON",
          message: "The request body contains invalid JSON."
        }
      });
      return;
    }

    response.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred."
      }
    });
  };

  app.use(errorHandler);

  return app;
}

export const app = createApp();
