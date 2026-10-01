import { describe, expect, it } from "vitest";
import { rebuildDerivedState } from "./derived";
import { heartLost, heartsRefilled, lessonCompleted, reviewGraded, testId } from "./test-helpers";
import type { ProgressEvent } from "./events";

describe("rebuildDerivedState", () => {
  it("derives completions, settings (last-write-wins), xp, hearts together", () => {
    const events: ProgressEvent[] = [
      lessonCompleted("2026-07-09T10:00:00Z", { lessonId: "l1", xp: 15 }),
      heartLost("2026-07-09T10:05:00Z"),
      heartsRefilled("2026-07-09T10:10:00Z"),
      {
        id: testId(9001),
        deviceId: "d",
        occurredAt: "2026-07-09T10:11:00Z",
        tzOffsetMin: 0,
        kind: "settings_changed",
        key: "stress_marks",
        value: "off",
      },
      {
        id: testId(9002),
        deviceId: "d",
        occurredAt: "2026-07-09T10:12:00Z",
        tzOffsetMin: 0,
        kind: "settings_changed",
        key: "stress_marks",
        value: "on",
      },
    ];
    const s = rebuildDerivedState(events, new Date("2026-07-09T11:00:00Z"), 0, null);
    expect(s.completedLessonIds).toEqual(["l1"]);
    expect(s.settings["stress_marks"]).toBe("on");
    expect(s.xp.total).toBe(15);
    expect(s.hearts.hearts).toBe(5);
    expect(s.streak.current).toBe(1);
    expect(s.lastAppliedEventId).toBe(testId(9002));
  });

  it("is insensitive to input order (E4 deterministic ordering)", () => {
    const events: ProgressEvent[] = [
      lessonCompleted("2026-07-08T10:00:00Z", { lessonId: "a", xp: 10 }),
      lessonCompleted("2026-07-09T10:00:00Z", { lessonId: "b", xp: 10 }),
      heartLost("2026-07-09T10:05:00Z"),
      reviewGraded("2026-07-09T10:06:00Z", "v1", "good"),
    ];
    const now = new Date("2026-07-09T12:00:00Z");
    const a = rebuildDerivedState(events, now, 0, null);
    const b = rebuildDerivedState([...events].reverse(), now, 0, null);
    expect(b).toEqual(a);
  });

  it("applies a retried event id once", () => {
    const completion = lessonCompleted("2026-07-09T10:00:00Z", {
      lessonId: "l1",
      xp: 15,
    });
    const state = rebuildDerivedState(
      [completion, { ...completion }],
      new Date("2026-07-09T11:00:00Z"),
      0,
      null,
    );

    expect(state.xp.total).toBe(15);
    expect(state.streak.current).toBe(1);
    expect(state.completedLessonIds).toEqual(["l1"]);
    expect(state.lastAppliedEventId).toBe(completion.id);
  });

  it("keeps the first payload when a conflicting retry claims an earlier time", () => {
    const first = lessonCompleted("2026-07-09T10:00:00Z", {
      lessonId: "persisted",
      xp: 10,
    });
    const conflict = lessonCompleted("2026-07-08T10:00:00Z", {
      lessonId: "conflict",
      xp: 999,
    });
    conflict.id = first.id;
    const state = rebuildDerivedState(
      [first, conflict],
      new Date("2026-07-09T11:00:00Z"),
      0,
      null,
    );

    expect(state.xp.total).toBe(10);
    expect(state.completedLessonIds).toEqual(["persisted"]);
  });
});
