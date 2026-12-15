import { randomUUID } from "node:crypto";

const apiUrl = process.env.API_URL ?? "http://localhost:3000";
const webUrl = process.env.WEB_URL ?? "http://localhost:8080";

async function waitFor(url, label) {
  const deadline = Date.now() + 90_000;
  let lastError;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (response.ok) {
        return response;
      }
      lastError = new Error(`${label} returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  throw new Error(`${label} did not become ready: ${lastError?.message ?? "timeout"}`);
}

async function main() {
  const page = await waitFor(webUrl, "Frontend");
  const html = await page.text();

  if (!html.includes('id="root"')) {
    throw new Error("Frontend response does not contain the application root.");
  }
  console.log("PASS frontend is served by Nginx");

  await waitFor(`${apiUrl}/health/ready`, "API readiness");
  console.log("PASS API is ready and connected to PostgreSQL");

  const key = `docker-smoke-${randomUUID()}`;
  const payload = { amount: 12500, currency: "EUR" };

  const created = await fetch(`${apiUrl}/payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": key
    },
    body: JSON.stringify(payload)
  });
  const createdBody = await created.json();

  if (created.status !== 201 || !createdBody.id) {
    throw new Error(`Payment creation failed: HTTP ${created.status}`);
  }
  console.log("PASS first request creates a payment");

  const replay = await fetch(`${apiUrl}/payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": key
    },
    body: JSON.stringify(payload)
  });
  const replayBody = await replay.json();

  if (
    replay.status !== 201 ||
    replay.headers.get("Idempotency-Replayed") !== "true" ||
    replayBody.id !== createdBody.id
  ) {
    throw new Error("Retry did not replay the original payment response.");
  }
  console.log("PASS retry replays the original payment");

  const conflict = await fetch(`${apiUrl}/payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": key
    },
    body: JSON.stringify({ amount: 13000, currency: "EUR" })
  });
  const conflictBody = await conflict.json();

  if (
    conflict.status !== 409 ||
    conflictBody.error?.code !== "IDEMPOTENCY_KEY_REUSED"
  ) {
    throw new Error(`Payload mismatch was not rejected: HTTP ${conflict.status}`);
  }
  console.log("PASS changed payload returns 409 Conflict");
  console.log("Docker Compose end-to-end smoke test passed.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
