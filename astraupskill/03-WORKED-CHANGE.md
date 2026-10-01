# Serialize mutation and reconciliation together

The old mental model was append input, append to memory, then reduce. The corrected model is attempt the persistent operation, read the accepted log, publish that log, reduce it, and save the derived snapshot. The queue encloses this entire sequence. Queuing only the DAO call would still allow overlapping readbacks and snapshot publications to finish in the wrong order.

record and mergeRemote capture whether the write failed separately from the error value. JavaScript permits throwing undefined, so checking whether an error variable is truthy would not reliably represent failure. After reconciliation, the operation rethrows the captured value when the explicit failure flag is set. The internal queue tail absorbs rejection only to keep future work runnable; it does not hide the error from the caller.

replaceEvent follows the same sequence. The outbox's clock_future branch calls it through useApp rather than directly invoking the DAO. This repairs a less obvious stale-state case: the server can reject a future event, the client can replace it successfully, and the following pull can contain zero events. The screen must still refresh without waiting for a nonempty remote batch.

hydrateStore also joins the queue. It reads events, cached derived state, and authentication metadata only after prior queued work. The cached snapshot is a convenience, while rederive computes from accepted events. These changes preserve the existing persistence interface and reducer contract without asserting stronger transactional guarantees than the DAO actually provides.

## Source excerpt

From [packages/app/src/state/store.ts](../packages/app/src/state/store.ts).

```ts
  replaceEvent: (oldId, replacement) =>
    enqueueEventWrite(async () => {
      let writeFailed = false;
      let writeError: unknown;
      try {
        await eventsDao.replaceEvent(oldId, replacement);
      } catch (error) {
        writeFailed = true;
        writeError = error;
      }
      const persisted = await eventsDao.listAll();
      set({ events: appendUniqueEvents([], persisted) });
      get().rederive();
      await kvSet("derived_snapshot", get().derived);
      if (writeFailed) throw writeError;
    }),

  rederive: () => {
    const { events, bundle } = get();
    set({ derived: rebuildDerivedState(events, new Date(), currentTzOffsetMin(), bundle) });
  },
}));

/** Boot hydration: cached snapshot first, then authoritative re-reduce. */
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
