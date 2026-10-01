# Test ordering with controlled promises

The store tests use a Map-backed DAO fixture that implements first-write-wins insertion. This is more useful than returning an empty array from every mock: the store must read back the payload that the fixture actually retained. Sequential retries and conflicting payloads verify both the event list and the derived XP or completed-lesson state.

The concurrency tests deliberately hold the first append on a promise. They start a second operation while the first is blocked and assert that its DAO method has not run. Releasing the promise lets both finish, after which the test inspects the final authoritative snapshot. This controls the interleaving without relying on a guessed sleep duration.

A partial-failure case inserts one row and then throws. The public record call rejects, but the store still displays the retained row. A subsequent conflicting retry proves that the queue remains usable after rejection and that the original payload still wins.

The correction-and-hydration regression queues a record, a replacement, and hydration. Neither replacement nor readback may overtake the blocked append. After release, the corrected event appears exactly once and contributes fifteen XP, without any remote pull being necessary.

These are store contract tests, not device database tests. They do not prove native SQLite rollback or web persistence durability. When a failure appears only on a device, inspect the real adapter after confirming this ordering contract. Shared reducer tests separately verify duplicate identity handling so store fixtures are not the only protection against double counting.

## Source excerpt

From [packages/app/src/state/store.test.ts](../packages/app/src/state/store.test.ts).

```ts
  it("queues clock correction and hydration behind a pending record without a remote pull", async () => {
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => { release = resolve; });
    dao.append.mockImplementationOnce(async (events: ProgressEvent[]) => {
      for (const event of events) dao.persisted.set(event.id, event);
      await blocked;
    });
    const replacement = { ...completion, id: "corrected-id", occurredAt: "2026-07-08T10:00:00Z" };
    const record = useApp.getState().record([completion]);
    const correction = useApp.getState().replaceEvent(completion.id, replacement);
    const hydration = hydrateStore();
    await vi.waitFor(() => expect(dao.append).toHaveBeenCalledTimes(1));
    expect(dao.replaceEvent).not.toHaveBeenCalled();
    expect(dao.listAll).not.toHaveBeenCalled();
    release();
    await Promise.all([record, correction, hydration]);
    expect(useApp.getState().events).toEqual([replacement]);
    expect(useApp.getState().derived?.xp.total).toBe(15);
  });

  it("keeps the first in-memory payload for a conflicting duplicate id", async () => {
    await useApp.getState().record([completion]);
    await useApp.getState().record([{ ...completion, lessonId: "conflict", xp: 999 }]);

```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
