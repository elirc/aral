# Trace one delayed local event

Draw four columns: caller, queue, DAO, and published store. Put the initial completion A in the caller column and an empty Map in the DAO column. Start record(A), insert A into the fixture, and pause the append before it returns. The published store has not yet been refreshed. That intermediate state is intentional because the queued operation has not reached its reconciliation phase.

Now enqueue replaceEvent(A, B), where B carries the corrected time and a new identifier, followed by hydrateStore. Both requests have promises, but neither may enter its read or write phase yet. Check the fixture spy counts at this exact point. A replacement call or listAll read would demonstrate that the shared ordering boundary had been bypassed.

Release the append. record reads A, reduces it, and persists its snapshot. Replacement then removes A, adds B, reads B, reduces it, and persists the corrected snapshot. Hydration finally reads the accepted log and metadata and publishes B again. The final XP remains fifteen because replacement represents one completion, not a second award.

Repeat the trace with append throwing after inserting A. Its reconciliation still publishes A before rejecting, and the caught tail permits replacement to proceed. Finally, repeat with an empty pull after replacement. Nothing further must happen for the screen to show B. This last trace is why the outbox call site matters as much as the store helper. Keep the native adapter's non-atomic replacement behavior as a separate investigation rather than assuming this timeline proves database rollback.

## Source excerpt

From [packages/app/src/db/sync/outbox.ts](../packages/app/src/db/sync/outbox.ts).

```ts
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
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
