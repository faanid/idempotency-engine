export interface PaymentPayload {
  amount: number;
  currency: string;
}

export interface PaymentResponse {
  id: string;
  amount: number;
  currency: string;
  createdAt: string;
}

export interface ApiResponse {
  status: number;
  replayed: boolean;
  body: PaymentResponse | { error?: { code?: string; message?: string } } | null;
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "/api").replace(/\/$/, "");

export async function createPayment(key: string, payload: PaymentPayload): Promise<ApiResponse> {
  const response = await fetch(`${apiBaseUrl}/payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": key
    },
    body: JSON.stringify(payload)
  });

  const body = await response.json().catch(() => null);
  return {
    status: response.status,
    replayed: response.headers.get("Idempotency-Replayed") === "true",
    body
  };
}

export async function checkApiHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${apiBaseUrl}/health/ready`);
    return response.ok;
  } catch {
    return false;
  }
}