import { describe, expect, it } from "vitest";
import { rebuildDerivedState, type ProgressEvent } from "@aral/shared";

/**
 * T12 property test: applying 500 random events one at a time (the store's
 * incremental path re-derives over the ordered log after each append) ends
 * in exactly the state a from-scratch rebuild produces — regardless of the
 * arrival order of events (E4 deterministic ordering).
 */

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomEvents(count: number, rand: () => number): ProgressEvent[] {
  const events: ProgressEvent[] = [];
  const start = Date.UTC(2026, 0, 1);
  for (let i = 0; i < count; i++) {
    const occurredAt = new Date(start + Math.floor(rand() * 90) * 86_400_000 + Math.floor(rand() * 86_400_000)).toISOString();
    const base = {
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      deviceId: rand() < 0.5 ? "device-a" : "device-b",
      occurredAt,
      tzOffsetMin: [0, 480, -420][Math.floor(rand() * 3)]!,
    };
    const roll = rand();
    if (roll < 0.3) {
      events.push({ ...base, kind: "lesson_completed", lessonId: `l${Math.floor(rand() * 5)}`, perfect: rand() < 0.3, xp: 10 });
    } else if (roll < 0.5) {
      events.push({ ...base, kind: "heart_lost" });
    } else if (roll < 0.6) {
      events.push({ ...base, kind: "hearts_refilled", source: "review" });
    } else if (roll < 0.75) {
      events.push({ ...base, kind: "review_graded", itemType: "vocab", itemId: `v${Math.floor(rand() * 10)}`, grade: (["again", "hard", "good", "easy"] as const)[Math.floor(rand() * 4)]! });
    } else if (roll < 0.9) {
      events.push({ ...base, kind: "review_completed", itemCount: 20, xp: 10 });
    } else {
      events.push({ ...base, kind: "settings_changed", key: "stress_marks", value: rand() < 0.5 ? "on" : "off" });
    }
  }
  return events;
}

describe("derived state: rebuild == incremental (T12)", () => {
  it("500 random events, applied one-by-one, equal a from-scratch rebuild", () => {
    const rand = mulberry32(42);
    const all = randomEvents(500, rand);
    const now = new Date(Date.UTC(2026, 3, 1, 12));
    const tz = 480;

    // incremental path: re-derive after each append (what the store does)
    let incrementalEvents: ProgressEvent[] = [];
    let incremental = rebuildDerivedState(incrementalEvents, now, tz, null);
    for (const ev of all) {
      incrementalEvents = [...incrementalEvents, ev];
      incremental = rebuildDerivedState(incrementalEvents, now, tz, null);
    }

    // from-scratch rebuild over a shuffled copy (sync may deliver any order)
    const shuffled = [...all].sort(() => rand() - 0.5);
    const rebuilt = rebuildDerivedState(shuffled, now, tz, null);

    expect(rebuilt).toEqual(incremental);
  });
});
