import type { ProgressEvent } from "./events";

/** Deterministic uuid-shaped ids for tests ("00000000-0000-4000-8000-<12 digits>"). */
export function testId(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

let counter = 0;
export function nextTestId(): string {
  counter += 1;
  return testId(counter);
}

export function baseEvent(occurredAt: string, tzOffsetMin = 0) {
  return {
    id: nextTestId(),
    deviceId: "test-device",
    occurredAt,
    tzOffsetMin,
  };
}

export function lessonCompleted(
  occurredAt: string,
  opts: { lessonId?: string; perfect?: boolean; xp?: number; tzOffsetMin?: number } = {},
): ProgressEvent {
  return {
    ...baseEvent(occurredAt, opts.tzOffsetMin ?? 0),
    kind: "lesson_completed",
    lessonId: opts.lessonId ?? "l1",
    perfect: opts.perfect ?? false,
    xp: opts.xp ?? 10,
  };
}

export function heartLost(occurredAt: string): ProgressEvent {
  return { ...baseEvent(occurredAt), kind: "heart_lost" };
}

export function heartsRefilled(
  occurredAt: string,
  source: "review" | "regen" | "ad" = "review",
): ProgressEvent {
  return { ...baseEvent(occurredAt), kind: "hearts_refilled", source };
}

export function reviewGraded(
  occurredAt: string,
  itemId: string,
  grade: "again" | "hard" | "good" | "easy",
  itemType: "vocab" | "sentence" = "vocab",
): ProgressEvent {
  return { ...baseEvent(occurredAt), kind: "review_graded", itemType, itemId, grade };
}
