import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { describe, expect, it } from "vitest";
import type { Hono } from "hono";
import {
  rebuildDerivedState,
  type DerivedState,
  type ProgressEvent,
} from "@aral/shared";
import { buildApp } from "../src/app";
import { createDb } from "../src/db";
import type { AppRouter } from "../src/router";

/**
 * T14: two simulated devices converge to identical derived state after
 * interleaved offline activity. Each device mirrors the client architecture:
 * a local event log with synced flags, a pull cursor, push-then-pull sync.
 */

const NOW = new Date("2026-07-09T12:00:00Z");
const TZ = 480;

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

class Device {
  events = new Map<string, { ev: ProgressEvent; synced: boolean }>();
  cursor = 0;
  private counter = 0;

  constructor(
    public name: string,
    private client: ReturnType<typeof makeClient>,
  ) {}

  /** offline action: append to the local log only */
  act(partial: DistributiveOmit<ProgressEvent, "id" | "deviceId" | "tzOffsetMin">) {
    this.counter += 1;
    const deviceDigit = "abc".indexOf(this.name) + 1; // 1 hex char per device
    const ev = {
      ...partial,
      id: `00000000-0000-4000-8000-${deviceDigit}${String(this.counter).padStart(11, "0")}`,
      deviceId: this.name,
      tzOffsetMin: TZ,
    } as ProgressEvent;
    this.events.set(ev.id, { ev, synced: false });
  }

  /** the sync worker: push unsynced, then pull from cursor (C3) */
  async sync() {
    const unsynced = [...this.events.values()].filter((e) => !e.synced).map((e) => e.ev);
    if (unsynced.length > 0) {
      const res = await this.client.sync.push.mutate({ events: unsynced });
      for (const id of res.accepted) {
        const entry = this.events.get(id);
        if (entry) entry.synced = true;
      }
    }
    for (;;) {
      const res = await this.client.sync.pull.query({ cursor: this.cursor });
      for (const ev of res.events) {
        if (!this.events.has(ev.id)) this.events.set(ev.id, { ev, synced: true });
      }
      if (res.nextCursor === this.cursor) break;
      this.cursor = res.nextCursor;
      if (res.events.length < 500) break;
    }
  }

  derived(): DerivedState {
    return rebuildDerivedState([...this.events.values()].map((e) => e.ev), NOW, TZ, null);
  }
}

function makeClient(app: Hono, token: string) {
  return createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url: "http://test.local/trpc",
        fetch: async (input, init) =>
          app.request(input instanceof Request ? input : String(input), init),
        headers: { authorization: `Bearer ${token}` },
      }),
    ],
  });
}

describe("two-device sync convergence (T14)", () => {
  it("interleaved offline activity converges to identical derived state", async () => {
    const app = await buildApp({ db: createDb(":memory:"), bundlesDir: "/nonexistent", now: () => NOW });
    const bootstrap = makeClient(app, "");
    const { accessToken } = await bootstrap.auth.register.mutate({
      email: "sync@test.co",
      password: "password1",
    });

    const deviceA = new Device("a", makeClient(app, accessToken));
    const deviceB = new Device("b", makeClient(app, accessToken));

    // day 1: device A works offline
    deviceA.act({ kind: "lesson_completed", lessonId: "l1", perfect: true, xp: 15, occurredAt: "2026-07-07T10:00:00+08:00" });
    deviceA.act({ kind: "heart_lost", occurredAt: "2026-07-07T10:05:00+08:00" });
    deviceA.act({ kind: "settings_changed", key: "stress_marks", value: "off", occurredAt: "2026-07-07T10:06:00+08:00" });

    // day 2: device B (still never synced) works offline too
    deviceB.act({ kind: "lesson_completed", lessonId: "l2", perfect: false, xp: 10, occurredAt: "2026-07-08T09:00:00+08:00" });
    deviceB.act({ kind: "review_graded", itemType: "vocab", itemId: "v1", grade: "good", occurredAt: "2026-07-08T09:10:00+08:00" });
    deviceB.act({ kind: "review_completed", itemCount: 1, xp: 10, occurredAt: "2026-07-08T09:11:00+08:00" });
    deviceB.act({ kind: "hearts_refilled", source: "review", occurredAt: "2026-07-08T09:11:01+08:00" });
    // B changes the same setting later than A did — deterministic order must win
    deviceB.act({ kind: "settings_changed", key: "stress_marks", value: "on", occurredAt: "2026-07-08T09:12:00+08:00" });

    // devices come online at different times; interleave sync cycles
    await deviceA.sync(); // A pushes; nothing of B's to pull yet
    await deviceB.sync(); // B pushes, pulls A's events
    await deviceA.sync(); // A pulls B's events

    const a = deviceA.derived();
    const b = deviceB.derived();

    expect(a).toEqual(b); // R9: convergence, no data loss
    expect(a.xp.total).toBe(35);
    expect(a.completedLessonIds.sort()).toEqual(["l1", "l2"]);
    expect(a.streak.current).toBe(2); // July 7 + July 8 (Manila days)
    expect(a.settings["stress_marks"]).toBe("on"); // later event wins deterministically
    expect(a.hearts.hearts).toBe(5); // refilled, then regen-capped

    // idempotency under re-sync: nothing changes
    await deviceA.sync();
    await deviceB.sync();
    expect(deviceA.derived()).toEqual(a);
    expect(deviceB.derived()).toEqual(b);

    // a third device with an empty log fully recovers state from the server
    const deviceC = new Device("c", makeClient(app, accessToken));
    await deviceC.sync();
    expect(deviceC.derived()).toEqual(a);
  });
});
