# Aral: one persisted event, one contribution

Aral derives learning progress from an event log. That design makes retries convenient only if every layer agrees about which events exist. SQLite already uses event identifiers to ignore repeated inserts. Before this change, the live store could append the incoming event anyway, so displayed progress and a subsequent reload could disagree. A retry could therefore look like additional XP until hydration rebuilt state from storage.

This course follows the repair through shared reduction, persistence, the app store, and synchronization. Start by locating each boundary in the codebase map. Calculate the conflicting-duplicate example in Concepts, then read the worked change to see why deduplicating an array alone was insufficient. The testing chapter explains the deliberately stateful DAO fixture and its limits. Practice and solutions focus on ordering, authoritative reads, and failure recovery.

The intended contract is first-write-wins for an event identifier. A later payload with the same identifier cannot replace the accepted lesson or XP value. Deduplication occurs before timestamp sorting so an earlier timestamp in a conflicting retry does not become a back door for replacing the original event.

The store also serializes asynchronous mutation-and-refresh operations. Local recording, remote merging, clock correction, and hydration participate in the same queue. After a write, it reads the persisted log and rebuilds the snapshot. This is an application ordering guarantee, not a claim that every DAO operation is a native database transaction. Keep that distinction visible while reading the tests and final verification record.

## Source excerpt

From [packages/app/src/state/store.ts](../packages/app/src/state/store.ts).

```ts
// SQLite writes and their snapshot refresh form one ordered operation. Without
// this queue, two callers can read back and publish snapshots out of order.
let eventWriteTail: Promise<void> = Promise.resolve();

function enqueueEventWrite(operation: () => Promise<void>): Promise<void> {
  const result = eventWriteTail.then(operation, operation);
  eventWriteTail = result.catch(() => undefined);
  return result;
}

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  bundle: null,
  derived: null,
  events: [],
  loggedIn: false,

  setBundle: (bundle) => {
    set({ bundle });
    get().rederive();
  },

  setLoggedIn: (loggedIn) => set({ loggedIn }),

  hydrate: (events, cached) => {
    set({ events: appendUniqueEvents([], events), derived: cached, ready: true });
    get().rederive();
  },
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
