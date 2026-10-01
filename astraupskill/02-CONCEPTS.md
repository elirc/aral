# Identity wins before timestamp ordering

Consider a persisted lesson completion with identifier A and fifteen XP. A network retry carries identifier A again. It represents the same event, so the derived total remains fifteen. Now change the retry to claim nine hundred ninety-nine XP and an earlier occurrence time. The identifier still identifies an already accepted event. Sorting by time before choosing the first duplicate would mistakenly prefer the conflicting retry. Choosing the first arrival before sorting preserves the accepted payload.

This contract differs from last-write-wins state synchronization. A progress event is an immutable contribution, not an editable row whose newest payload should replace the old one. If the application needs a correction, it must express that correction through its explicit replacement path. The clock correction path removes the original identifier and adds a replacement; its store refresh then reflects the actual resulting log.

The queue is a promise chain. Each operation begins after its predecessor settles. The public promise still rejects when an operation fails, while the internal tail catches that rejection so later operations can continue. Without that distinction, one failed write could permanently block all subsequent progress recording.

An authoritative read is equally important. An append may ignore a duplicate or fail after persisting an earlier row. Reconstructing memory from the proposed input would miss those outcomes. Reading listAll after the write attempt lets the store publish what actually survived, then surface the original failure. This does not make partial persistence disappear; it prevents the screen from inventing a different history.

## Source excerpt

From [packages/app/src/state/store.ts](../packages/app/src/state/store.ts).

```ts
  record: (newEvents) =>
    enqueueEventWrite(async () => {
      let writeFailed = false;
      let writeError: unknown;
      try {
        await eventsDao.append(newEvents);
      } catch (error) {
        writeFailed = true;
        writeError = error;
      }

      // The DAO is authoritative: INSERT OR IGNORE may have retained a
      // different payload for an existing id, and a failed batch may have
      // persisted an earlier row before throwing.
      const persisted = await eventsDao.listAll();
      set({ events: appendUniqueEvents([], persisted) });
      get().rederive();
      await kvSet("derived_snapshot", get().derived);
      if (writeFailed) throw writeError;
    }),

  mergeRemote: (remote) =>
    enqueueEventWrite(async () => {
      let writeFailed = false;
      let writeError: unknown;
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
