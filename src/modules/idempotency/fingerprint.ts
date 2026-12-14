import { createHash } from "node:crypto";

export function createRequestFingerprint(payload: {
  amount: number;
  currency: string;
}): string {
  const normalizedPayload = JSON.stringify({
    amount: payload.amount,
    currency: payload.currency
  });

  return createHash("sha256").update(normalizedPayload).digest("hex");
}
