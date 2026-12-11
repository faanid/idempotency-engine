export type IdempotencyState = "processing" | "completed";

export interface IdempotencyRecord {
  readonly scope: string;
  readonly key: string;
  readonly requestHash: string;
  readonly state: IdempotencyState;
  readonly createdAt: string;
  readonly responseStatus?: number;
  readonly responseBody?: unknown;
}

export interface ReserveIdempotencyInput {
  scope: string;
  key: string;
  requestHash: string;
}

export type ReserveIdempotencyResult =
  | { created: true; record: IdempotencyRecord }
  | { created: false; record: IdempotencyRecord };

export interface IdempotencyStore {
  get(scope: string, key: string): IdempotencyRecord | undefined;
  reserve(input: ReserveIdempotencyInput): ReserveIdempotencyResult;
  complete(
    scope: string,
    key: string,
    requestHash: string,
    responseStatus: number,
    responseBody: unknown
  ): IdempotencyRecord;
  release(scope: string, key: string, requestHash: string): boolean;
}
