# Solutions and review questions

The first exercise retains A's original payload throughout. The event list has one element, total XP is fifteen, and the original lesson remains completed. The conflicting retry is ignored because identity governs acceptance. A reducer that sums all received payloads would disagree with the database even if the UI appeared correct immediately after the first call.

In the second exercise, deduplicating before sorting retains the first accepted payload. Sorting first can move the conflicting retry ahead of the original and select it instead. The regression should use different payload values as well as different timestamps; two identical duplicates cannot expose the mistake.

For the blocked append, the queued merge does not begin until append, authoritative read, reduction, and snapshot persistence settle. After release, the merge runs and performs its own readback and publication. This ensures the last published snapshot includes both accepted operations.

For partial failure, the record promise rejects while the store reflects the row that survived. The internal tail is replaced with a caught promise, allowing the next operation to start. Catching only at the UI would not repair a permanently rejected internal chain.

For clock correction, the queued replacement refreshes state itself. An empty pull therefore does not prevent the corrected timestamp and identifier from reaching the screen. Calling the DAO directly would bypass this guarantee. During review, ask which public mutation paths join the queue, which state is authoritative, and what happens after a thrown write. Also ask what the tests cannot establish: the Map fixture cannot prove the actual SQLite adapter's transactional or durability behavior.

## Source excerpt

From [packages/app/src/state/store.ts](../packages/app/src/state/store.ts).

```ts
function enqueueEventWrite(operation: () => Promise<void>): Promise<void> {
  const result = eventWriteTail.then(operation, operation);
  eventWriteTail = result.catch(() => undefined);
  return result;
}

export const useApp = create<AppState>((set, get) => ({
  ready: false,
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
