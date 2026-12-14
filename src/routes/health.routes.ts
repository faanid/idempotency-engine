import { Router } from "express";
import type { Pool } from "pg";

export function createHealthRouter(database: Pool): Router {
  const router = Router();

  router.get("/", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });

  router.get("/ready", async (_request, response) => {
    try {
      await database.query("SELECT 1");
      response.status(200).json({ status: "ready" });
    } catch {
      response.status(503).json({ status: "not_ready" });
    }
  });

  return router;
}
