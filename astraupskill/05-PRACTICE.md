# Predict retries, failures, and clock correction

Exercise one: record completion A with fifteen XP, then retry A unchanged, then retry A with a different lesson and nine hundred ninety-nine XP. Predict the stored log, live event list, total XP, and completed lesson identifiers after each call. Explain why the third payload does not become authoritative merely because it arrived later.

Exercise two: give that conflicting retry an earlier occurredAt timestamp. Compare deduplication-before-sort with sort-before-deduplication. Write a minimal input sequence that makes the two algorithms choose different payloads. State which algorithm matches INSERT OR IGNORE semantics.

Exercise three: block a local append after its first row is persisted. While blocked, enqueue a remote merge. Identify which calls may have started and which must remain waiting. Then release the append and predict the final order of operations. Your answer should include the snapshot write, not only the two DAO mutations.

Exercise four: make append throw after retaining one event. Predict the caller's result and the live state. Then enqueue another valid record. Explain the role of the caught internal tail in allowing that later operation to proceed.

Exercise five: a future-clock event is rejected, replaced locally, and followed by an empty remote pull. Trace the path from the outbox worker to replaceEvent and the new snapshot. Describe the stale display that would return if the worker called the DAO directly again. Keep your proposed assertions about application state separate from claims about native transaction atomicity.

## Source excerpt

From [packages/app/src/state/store.test.ts](../packages/app/src/state/store.test.ts).

```ts
  it("reconciles a partially persisted write before surfacing its failure", async () => {
    dao.append.mockImplementationOnce(async (events: ProgressEvent[]) => {
      dao.persisted.set(events[0]!.id, events[0]!);
      throw new Error("simulated persistence failure");
    });

    await expect(useApp.getState().record([completion])).rejects.toThrow(
      "simulated persistence failure",
    );
    expect(useApp.getState().events).toEqual([completion]);

    await useApp
      .getState()
      .record([{ ...completion, lessonId: "conflict", xp: 999 }]);
    expect(useApp.getState().events).toEqual([completion]);
  });

  it("orders remote merges behind local writes and publishes one authoritative snapshot", async () => {
    let releaseLocal!: () => void;
    const localBlocked = new Promise<void>((resolve) => {
      releaseLocal = resolve;
    });
    dao.append.mockImplementationOnce(async (events: ProgressEvent[]) => {
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
