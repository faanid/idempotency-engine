# In-memory Idempotency Store

The first storage implementation keeps idempotency records in a process-local JavaScript Map.

## Record lifecycle

A record starts in the processing state when a request reserves a previously unused (scope, key) pair. The owner can then complete the record with the HTTP status and response body.

If processing fails before completion, the owner can release the processing record so a later retry can attempt the operation again.

## Concurrency

The reserve operation performs the existence check and insertion synchronously, without an await between them. In a single Node.js process, this makes claiming a key atomic with respect to other asynchronous request handlers: another handler cannot interleave between the check and the insertion.

This guarantee is limited to one Node.js process. It does not coordinate multiple processes or servers.

## Limitations

- Records are lost when the process restarts.
- Multiple application instances do not share records.
- This implementation is intended for learning and single-process execution, not as durable production storage.
