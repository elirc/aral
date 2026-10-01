# Read the accepted checks and their limits

The recorded commands below define the completed verification scope. Test results are accepted only after a command terminates successfully. Installation output, source inspection, and a still-running process are not test passes. Failed setup attempts remain in the campaign history rather than being rewritten as successful evidence.

Shared reducer tests protect first-arrival event identity before sorting. Store tests protect reconciliation after ignored inserts, competing operations, partial write failure, and queued clock correction followed by hydration. Their Map-backed DAO fixture is intentionally stateful, but it remains a mock of the persistence boundary. Native SQLite transactions, device restarts, and deployed synchronization require separate environments and are not implied by these results.

Type checking provides another useful boundary: the store exposes the replacement operation in its state interface, and the outbox caller must pass a ProgressEvent. It cannot establish runtime persistence semantics, which is why the behavioral tests inspect final events and derived progress as well as method calls.

Reproduction should use the repository scripts and the exact accepted command arguments captured with this delivery. Avoid copying the user's original database into a test workspace. The changed source is staged independently, and original snapshots make review reversible. The course complements the existing Aral documentation and does not claim that reading or passing software checks establishes a learner's mastery.

Known limits include process-local queueing and the DAO's existing replacement semantics. The queue coordinates callers using this store instance; it is not a cross-process lock or a substitute for database constraints. Those distinctions should remain explicit in future fixes and reports.

## Source excerpt

From [packages/app/src/state/store.ts](../packages/app/src/state/store.ts).

```ts
/** Boot hydration: cached snapshot first, then authoritative re-reduce. */
export async function hydrateStore(): Promise<void> {
  return enqueueEventWrite(async () => {
    const [events, cached, tokens] = await Promise.all([
      eventsDao.listAll(),
      kvGet<DerivedState>("derived_snapshot"),
      kvGet("auth_tokens"),
    ]);
    useApp.getState().setLoggedIn(tokens !== null);
    useApp.getState().hydrate(events, cached);
  });
}
```

## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)

## Additional observed limitation

A later shared-suite rerun passed 62 tests but failed the existing 50 ms performance assertion at 157 ms on this resource-constrained host. The earlier full workspace run passed all 102 tests. After a test-fixture typing correction, the four derived-state tests passed again and the complete workspace type check passed. The performance threshold was not weakened; these results do not establish consistent latency on this host.

## Recorded command evidence

The accepted test evidence covers **102 distinct passing tests**. The commands below define the verified scope; repeated targeted runs do not increase the count.

| Check | Recorded command | Exit | Evidence |
|---|---|---:|---|
| `astra-aral-tests-r2` | `["node", "C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js", "run", "test", "--workspaces", "--if-present", "--", "--maxWorkers=1", "--minWorkers=1", "--testTimeout=30000", "--hookTimeout=30000"]` | 0 | [record](evidence/astra-aral-tests-r2.json), [log](evidence/astra-aral-tests-r2.log) |
| `astra-aral-derived-tests-r4` | `["node", "C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js", "run", "test", "--workspace", "@aral/shared", "--", "src/derived.test.ts", "--maxWorkers=1", "--minWorkers=1", "--testTimeout=30000"]` | 0 | [record](evidence/astra-aral-derived-tests-r4.json), [log](evidence/astra-aral-derived-tests-r4.log) |
| `astra-aral-typecheck-r2` | `["node", "C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js", "run", "typecheck"]` | 0 | [record](evidence/astra-aral-typecheck-r2.json), [log](evidence/astra-aral-typecheck-r2.log) |
