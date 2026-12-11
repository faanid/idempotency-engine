import type {
  IdempotencyRecord,
  IdempotencyStore,
  ReserveIdempotencyInput,
  ReserveIdempotencyResult
} from "./idempotency.types.js";

export class InMemoryIdempotencyStore implements IdempotencyStore {
  private readonly records = new Map<string, IdempotencyRecord>();

  get(scope: string, key: string): IdempotencyRecord | undefined {
    return this.records.get(this.createStorageKey(scope, key));
  }

  reserve(input: ReserveIdempotencyInput): ReserveIdempotencyResult {
    const storageKey = this.createStorageKey(input.scope, input.key);
    const existingRecord = this.records.get(storageKey);

    if (existingRecord) {
      return { created: false, record: existingRecord };
    }

    const record: IdempotencyRecord = {
      scope: input.scope,
      key: input.key,
      requestHash: input.requestHash,
      state: "processing",
      createdAt: new Date().toISOString()
    };

    this.records.set(storageKey, record);

    return { created: true, record };
  }

  complete(
    scope: string,
    key: string,
    requestHash: string,
    responseStatus: number,
    responseBody: unknown
  ): IdempotencyRecord {
    const storageKey = this.createStorageKey(scope, key);
    const currentRecord = this.records.get(storageKey);

    if (!currentRecord || currentRecord.requestHash !== requestHash) {
      throw new Error("Cannot complete an idempotency record that is not owned by this request.");
    }

    if (currentRecord.state !== "processing") {
      throw new Error("Only processing idempotency records can be completed.");
    }

    const completedRecord: IdempotencyRecord = {
      ...currentRecord,
      state: "completed",
      responseStatus,
      responseBody
    };

    this.records.set(storageKey, completedRecord);

    return completedRecord;
  }

  release(scope: string, key: string, requestHash: string): boolean {
    const storageKey = this.createStorageKey(scope, key);
    const currentRecord = this.records.get(storageKey);

    if (
      !currentRecord ||
      currentRecord.requestHash !== requestHash ||
      currentRecord.state !== "processing"
    ) {
      return false;
    }

    return this.records.delete(storageKey);
  }

  private createStorageKey(scope: string, key: string): string {
    return JSON.stringify([scope, key]);
  }
}
