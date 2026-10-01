# Map the log, reducer, store, and sync worker

The shared package defines ProgressEvent and rebuildDerivedState. The reducer is used to calculate XP, completed lessons, and other learning state from events. Its new firstEventsById step runs before event ordering. This protects every caller of the shared reducer, not only the visible app store.

The events DAO owns persistent append, remote merge, list, and replacement operations. Append and merge use SQLite INSERT OR IGNORE semantics. listAll returns the actual stored events. The distinction matters when a batch contains an identifier that already exists with a different payload: the caller's proposed payload is not necessarily the one storage retained.

The Zustand store publishes events and derived state to the application. record and mergeRemote queue a DAO write followed by a read and snapshot refresh. replaceEvent uses that same ordering boundary for clock corrections. hydrateStore queues its reads and publication, avoiding a boot or account-reset hydration overtaking an already queued mutation.

The outbox worker pushes unsynced events and pulls remote events. A clock_future rejection replaces the original with a fresh identifier and corrected timestamp. That replacement now passes through the store, so even a subsequent empty pull leaves the screen consistent with the corrected local log. Marking an event synced changes delivery bookkeeping; it does not add a second contribution to learning progress.

Use these boundaries when debugging. A duplicate contribution points first to event identity and reduction. A stale screen after a successful write points to publication ordering. A missing durable event requires inspecting the DAO and its persistence behavior separately from the in-memory store.

## Source excerpt

From [packages/app/src/db/sync/outbox.ts](../packages/app/src/db/sync/outbox.ts).

```ts
async function pushOnce(): Promise<void> {
  const unsynced = await eventsDao.listUnsynced();
  if (unsynced.length === 0) return;
  for (let i = 0; i < unsynced.length; i += 500) {
    const batch = unsynced.slice(i, i + 500);
    const res = await trpc.sync.push.mutate({ events: batch });
    await eventsDao.markSynced(res.accepted);
    // E5: clamp clock-future events to (client) present, regenerate id, retry next cycle
    for (const rej of res.rejected) {
      if (rej.reason !== "clock_future") continue;
      const original = batch.find((e) => e.id === rej.id);
      if (!original) continue;
      console.warn(`sync: clamping clock-future event ${rej.id}`);
      const now = new Date();
      const replacement = ProgressEvent.parse({
        ...original,
        id: newUuid(),
        occurredAt: isoWithOffset(now),
        tzOffsetMin: currentTzOffsetMin(now),
      });
      await useApp.getState().replaceEvent(rej.id, replacement);
    }
  }
}

async function pullOnce(): Promise<void> {
  let cursor = (await kvGet<number>("sync_cursor")) ?? 0;
  for (;;) {
    const res = await trpc.sync.pull.query({ cursor });
    if (res.events.length > 0) await useApp.getState().mergeRemote(res.events);
    if (res.nextCursor === cursor) break;
    cursor = res.nextCursor;
    await kvSet("sync_cursor", cursor);
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
