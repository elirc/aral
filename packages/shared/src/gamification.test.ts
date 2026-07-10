import { describe, expect, it } from "vitest";
import { computeHearts, computeStreak, computeXp, HEART_REGEN_MS, MAX_HEARTS } from "./gamification";
import { heartLost, heartsRefilled, lessonCompleted } from "./test-helpers";
import type { ProgressEvent } from "./events";

const MANILA = 480; // UTC+8
const LA = -420; // UTC-7 (PDT)

describe("computeXp", () => {
  it("sums lesson and review xp; today uses each event's own timezone", () => {
    const events: ProgressEvent[] = [
      lessonCompleted("2026-07-08T23:30:00+08:00", { xp: 10, tzOffsetMin: MANILA }), // July 8 Manila
      lessonCompleted("2026-07-09T08:00:00+08:00", { xp: 15, tzOffsetMin: MANILA }), // July 9 Manila
    ];
    // "now" = July 9 in Manila
    const { total, today } = computeXp(events, new Date("2026-07-09T12:00:00+08:00"), MANILA);
    expect(total).toBe(25);
    expect(today).toBe(15);
  });
});

describe("computeHearts", () => {
  const T0 = "2026-07-09T00:00:00Z";
  const at = (ms: number) => new Date(Date.parse(T0) + ms).toISOString();

  it("loses hearts and floors at zero", () => {
    const events = Array.from({ length: 7 }, (_, i) => heartLost(at(i * 1000)));
    expect(computeHearts(events, new Date(at(10_000))).hearts).toBe(0);
  });

  it("regenerates one heart exactly at each 4h boundary", () => {
    const events = [heartLost(at(0)), heartLost(at(1000))];
    expect(computeHearts(events, new Date(at(HEART_REGEN_MS - 1))).hearts).toBe(3);
    expect(computeHearts(events, new Date(at(HEART_REGEN_MS))).hearts).toBe(4);
    expect(computeHearts(events, new Date(at(2 * HEART_REGEN_MS - 1))).hearts).toBe(4);
    expect(computeHearts(events, new Date(at(2 * HEART_REGEN_MS))).hearts).toBe(5);
    expect(computeHearts(events, new Date(at(50 * HEART_REGEN_MS))).hearts).toBe(MAX_HEARTS);
  });

  it("reports nextRegenAt while below max, null at max", () => {
    const events = [heartLost(at(0))];
    const r = computeHearts(events, new Date(at(1000)));
    expect(r.nextRegenAt?.toISOString()).toBe(at(HEART_REGEN_MS));
    expect(computeHearts([], new Date(at(0))).nextRegenAt).toBeNull();
  });

  it("regen accrues between losses, and refill resets to max", () => {
    // lose 2, wait 4h (+1 back to 4), lose 1 more (3), then refill
    const events = [
      heartLost(at(0)),
      heartLost(at(1000)),
      heartLost(at(HEART_REGEN_MS + 2000)),
    ];
    expect(computeHearts(events, new Date(at(HEART_REGEN_MS + 3000))).hearts).toBe(3);
    const refilled = [...events, heartsRefilled(at(HEART_REGEN_MS + 4000))];
    expect(computeHearts(refilled, new Date(at(HEART_REGEN_MS + 5000))).hearts).toBe(MAX_HEARTS);
  });
});

describe("computeStreak", () => {
  it("counts consecutive local days once each", () => {
    const events = [
      lessonCompleted("2026-07-07T10:00:00+08:00", { tzOffsetMin: MANILA }),
      lessonCompleted("2026-07-07T22:00:00+08:00", { tzOffsetMin: MANILA }),
      lessonCompleted("2026-07-08T10:00:00+08:00", { tzOffsetMin: MANILA }),
      lessonCompleted("2026-07-09T10:00:00+08:00", { tzOffsetMin: MANILA }),
    ];
    const s = computeStreak(events, new Date("2026-07-09T12:00:00+08:00"), MANILA);
    expect(s.current).toBe(3);
    expect(s.todayDone).toBe(true);
  });

  it("handles negative tz offsets: 11 PM in LA is still that LA day", () => {
    // 2026-07-08T23:00 LA = 2026-07-09T06:00Z
    const events = [
      lessonCompleted("2026-07-08T23:00:00-07:00", { tzOffsetMin: LA }),
      lessonCompleted("2026-07-09T08:00:00-07:00", { tzOffsetMin: LA }),
    ];
    const s = computeStreak(events, new Date("2026-07-09T10:00:00-07:00"), LA);
    expect(s.current).toBe(2);
    expect(s.todayDone).toBe(true);
  });

  it("yesterday-only keeps the streak alive but todayDone false", () => {
    const events = [lessonCompleted("2026-07-08T10:00:00Z")];
    const s = computeStreak(events, new Date("2026-07-09T10:00:00Z"), 0);
    expect(s.current).toBe(1);
    expect(s.todayDone).toBe(false);
  });

  it("a missed day with no freeze resets to 0", () => {
    const events = [lessonCompleted("2026-07-06T10:00:00Z")];
    const s = computeStreak(events, new Date("2026-07-09T10:00:00Z"), 0);
    expect(s.current).toBe(0);
  });

  it("earns a freeze at 7 days and consumes it for a single missed day", () => {
    // 7 consecutive days -> 1 freeze; skip a day; complete again -> streak continues
    const days = [1, 2, 3, 4, 5, 6, 7, /* skip 8 */ 9];
    const events = days.map((d) =>
      lessonCompleted(`2026-07-${String(d).padStart(2, "0")}T10:00:00Z`),
    );
    const s = computeStreak(events, new Date("2026-07-09T12:00:00Z"), 0);
    expect(s.current).toBe(8); // 7 + the day after the frozen gap
    expect(s.freezes).toBe(0); // earned 1, consumed 1
  });

  it("banks at most 2 freezes over long streaks", () => {
    const events = Array.from({ length: 21 }, (_, i) => {
      const day = new Date(Date.UTC(2026, 5, 1 + i)); // June 1..21
      return lessonCompleted(day.toISOString());
    });
    const s = computeStreak(events, new Date(Date.UTC(2026, 5, 21, 12)), 0);
    expect(s.current).toBe(21);
    expect(s.freezes).toBe(2); // 3 earned but capped at 2
  });

  it("a 2-day gap with only 1 freeze resets", () => {
    const days = [1, 2, 3, 4, 5, 6, 7, /* skip 8, 9 */ 10];
    const events = days.map((d) =>
      lessonCompleted(`2026-07-${String(d).padStart(2, "0")}T10:00:00Z`),
    );
    const s = computeStreak(events, new Date("2026-07-10T12:00:00Z"), 0);
    expect(s.current).toBe(1);
  });
});

describe("performance (T3)", () => {
  it("reduces a 90-day simulated event log in <50ms", () => {
    const events: ProgressEvent[] = [];
    for (let day = 0; day < 90; day++) {
      const base = Date.UTC(2026, 0, 1 + day, 10);
      for (let n = 0; n < 5; n++) {
        events.push(lessonCompleted(new Date(base + n * 600_000).toISOString(), { xp: 10 }));
        events.push(heartLost(new Date(base + n * 600_000 + 1000).toISOString()));
      }
      events.push(heartsRefilled(new Date(base + 4_000_000).toISOString()));
    }
    const now = new Date(Date.UTC(2026, 3, 1));
    const start = performance.now();
    computeXp(events, now, 0);
    computeStreak(events, now, 0);
    computeHearts(events, now);
    const elapsed = performance.now() - start;
    expect(events.length).toBeGreaterThan(900);
    expect(elapsed).toBeLessThan(50);
  });
});
