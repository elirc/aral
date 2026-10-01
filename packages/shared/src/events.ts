import { z } from "zod";

/**
 * Progress events (spec §7). One immutable event per user action that matters.
 * E1: never updated or deleted. Ordering for reduction is (occurredAt, id),
 * ties broken by id lexicographic (E4) — deterministic on all devices.
 */
export const EventBase = z.object({
  id: z.string().uuid(), // client-generated uuid v4
  deviceId: z.string(), // stable per install
  occurredAt: z.string().datetime({ offset: true }), // device clock, ISO 8601 with offset
  tzOffsetMin: z.number().int(), // device tz offset at event time (+east of UTC, see DECISIONS D1)
});

export const ProgressEvent = z.discriminatedUnion("kind", [
  EventBase.extend({
    kind: z.literal("lesson_completed"),
    lessonId: z.string(),
    perfect: z.boolean(),
    xp: z.number().int(),
  }),
  EventBase.extend({
    kind: z.literal("review_completed"),
    itemCount: z.number().int(),
    xp: z.number().int(),
  }),
  EventBase.extend({
    kind: z.literal("review_graded"),
    itemType: z.enum(["vocab", "sentence"]),
    itemId: z.string(),
    grade: z.enum(["again", "hard", "good", "easy"]),
  }),
  EventBase.extend({ kind: z.literal("heart_lost") }),
  EventBase.extend({
    kind: z.literal("hearts_refilled"),
    source: z.enum(["review", "regen", "ad"]),
  }),
  EventBase.extend({ kind: z.literal("streak_freeze_earned") }),
  EventBase.extend({
    kind: z.literal("settings_changed"),
    key: z.string(),
    value: z.string(),
  }),
]);

export type ProgressEvent = z.infer<typeof ProgressEvent>;
export type EventKind = ProgressEvent["kind"];
export type ReviewGrade = Extract<ProgressEvent, { kind: "review_graded" }>["grade"];

/**
 * Apply the event-log's first-write-wins idempotency rule in arrival/storage
 * order. This must happen before timestamp ordering: a later conflicting
 * retry with the same id must not replace the payload SQLite retained with
 * `INSERT OR IGNORE` merely because it claims an earlier timestamp.
 */
export function firstEventsById<T extends { id: string }>(events: T[]): T[] {
  const seen = new Set<string>();
  return events.filter((event) => {
    if (seen.has(event.id)) return false;
    seen.add(event.id);
    return true;
  });
}

/** E4 ordering: (occurredAt, id), ties broken by id lexicographic. */
export function orderEvents<T extends { occurredAt: string; id: string }>(events: T[]): T[] {
  return [...events].sort((a, b) => {
    const ta = Date.parse(a.occurredAt);
    const tb = Date.parse(b.occurredAt);
    if (ta !== tb) return ta - tb;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** Local day number for a UTC instant at a tz offset (DECISIONS D1). */
export function localDayNumber(utcMs: number, tzOffsetMin: number): number {
  return Math.floor((utcMs + tzOffsetMin * 60_000) / 86_400_000);
}

/** Local calendar date string YYYY-MM-DD for a UTC instant at a tz offset. */
export function localDateString(utcMs: number, tzOffsetMin: number): string {
  const d = new Date(localDayNumber(utcMs, tzOffsetMin) * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/** Day number of a YYYY-MM-DD date string. */
export function dateStringToDayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

export function dayNumberToDateString(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}
