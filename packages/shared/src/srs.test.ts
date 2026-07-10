import { describe, expect, it } from "vitest";
import {
  applyGrade,
  computeSrsState,
  INITIAL_EASE,
  selectDueItems,
  srsItemKey,
  type SrsItemState,
} from "./srs";
import { dateStringToDayNumber } from "./events";
import { lessonCompleted, reviewGraded } from "./test-helpers";
import type { ProgressEvent, ReviewGrade } from "./events";

const DAY0 = dateStringToDayNumber("2026-07-09");

describe("applyGrade (§9 worked example)", () => {
  it("grades [good,good,again,good,hard,easy] from new -> intervals [1,3,0,1,1,3]", () => {
    let s: SrsItemState = { interval: 0, ease: INITIAL_EASE, due: "2026-07-10", reps: 0 };
    const grades: ReviewGrade[] = ["good", "good", "again", "good", "hard", "easy"];
    const intervals: number[] = [];
    const eases: number[] = [];
    for (const g of grades) {
      s = applyGrade(s, g, DAY0);
      intervals.push(s.interval);
      eases.push(s.ease);
    }
    // good: 0->1 (ease 2.5); good: round(1*2.5)=3; again: 0 (ease 2.3);
    // good: 0->1; hard: max(1, round(1*1.2))=1 (ease 2.15); easy: round(1*2.15*1.3)=3 (ease 2.3)
    expect(intervals).toEqual([1, 3, 0, 1, 1, 3]);
    expect(eases.map((e) => Number(e.toFixed(2)))).toEqual([2.5, 2.5, 2.3, 2.3, 2.15, 2.3]);
  });

  it("ease never drops below 1.3", () => {
    let s: SrsItemState = { interval: 0, ease: INITIAL_EASE, due: "2026-07-10", reps: 0 };
    for (let i = 0; i < 20; i++) s = applyGrade(s, "again", DAY0);
    expect(s.ease).toBe(1.3);
  });

  it("due date = graded day + interval", () => {
    const s = applyGrade({ interval: 0, ease: 2.5, due: "2026-07-09", reps: 0 }, "easy", DAY0);
    expect(s.interval).toBe(3);
    expect(s.due).toBe("2026-07-12");
  });
});

describe("computeSrsState", () => {
  const getLessonItems = (lessonId: string) =>
    lessonId === "l1"
      ? { vocabIds: ["v1", "v2"], sentenceIds: ["s1"] }
      : { vocabIds: [], sentenceIds: [] };

  it("lesson_completed introduces unseen items due tomorrow", () => {
    const events: ProgressEvent[] = [lessonCompleted("2026-07-09T10:00:00Z", { lessonId: "l1" })];
    const state = computeSrsState(events, getLessonItems);
    expect(state[srsItemKey("vocab", "v1")]).toEqual({
      interval: 0,
      ease: INITIAL_EASE,
      due: "2026-07-10",
      reps: 0,
    });
    expect(Object.keys(state)).toHaveLength(3);
  });

  it("re-completing a lesson does not reset graded items", () => {
    const events: ProgressEvent[] = [
      lessonCompleted("2026-07-09T10:00:00Z", { lessonId: "l1" }),
      reviewGraded("2026-07-10T10:00:00Z", "v1", "good"),
      lessonCompleted("2026-07-11T10:00:00Z", { lessonId: "l1" }),
    ];
    const state = computeSrsState(events, getLessonItems);
    expect(state[srsItemKey("vocab", "v1")]!.reps).toBe(1);
    expect(state[srsItemKey("vocab", "v1")]!.interval).toBe(1);
  });

  it("simulates 60 days of reviews without drift (T5)", () => {
    const events: ProgressEvent[] = [lessonCompleted("2026-01-01T10:00:00Z", { lessonId: "l1" })];
    const grades: ReviewGrade[] = ["good", "easy", "hard", "again"];
    for (let day = 1; day <= 60; day++) {
      const date = new Date(Date.UTC(2026, 0, 1 + day, 10)).toISOString();
      events.push(reviewGraded(date, "v1", grades[day % grades.length]!));
    }
    const state = computeSrsState(events, getLessonItems);
    const item = state[srsItemKey("vocab", "v1")]!;
    expect(item.reps).toBe(60);
    expect(item.ease).toBeGreaterThanOrEqual(1.3);
    expect(item.interval).toBeGreaterThanOrEqual(0);
    expect(dateStringToDayNumber(item.due)).toBeGreaterThanOrEqual(dateStringToDayNumber("2026-03-02"));
  });
});

describe("selectDueItems", () => {
  const now = new Date("2026-07-09T12:00:00Z");

  it("returns most-overdue graded items first, then new items, deterministic", () => {
    const state = {
      "vocab:new-b": { interval: 0, ease: 2.5, due: "2026-07-09", reps: 0 },
      "vocab:new-a": { interval: 0, ease: 2.5, due: "2026-07-09", reps: 0 },
      "vocab:overdue-3d": { interval: 1, ease: 2.5, due: "2026-07-06", reps: 2 },
      "vocab:overdue-1d": { interval: 1, ease: 2.5, due: "2026-07-08", reps: 2 },
      "vocab:due-today": { interval: 1, ease: 2.5, due: "2026-07-09", reps: 1 },
      "vocab:future": { interval: 5, ease: 2.5, due: "2026-07-14", reps: 3 },
    };
    expect(selectDueItems(state, now)).toEqual([
      "vocab:overdue-3d",
      "vocab:overdue-1d",
      "vocab:due-today",
      "vocab:new-a",
      "vocab:new-b",
    ]);
  });

  it("respects the limit", () => {
    const state = Object.fromEntries(
      Array.from({ length: 30 }, (_, i) => [
        `vocab:v${String(i).padStart(2, "0")}`,
        { interval: 1, ease: 2.5, due: "2026-07-01", reps: 1 },
      ]),
    );
    expect(selectDueItems(state, now, 20)).toHaveLength(20);
  });

  it("uses tz offset for the due boundary", () => {
    const state = { "vocab:v1": { interval: 1, ease: 2.5, due: "2026-07-10", reps: 1 } };
    // 2026-07-09 20:00Z is already July 10 in Manila (+480)
    const evening = new Date("2026-07-09T20:00:00Z");
    expect(selectDueItems(state, evening, 20, 0)).toEqual([]);
    expect(selectDueItems(state, evening, 20, 480)).toEqual(["vocab:v1"]);
  });
});
