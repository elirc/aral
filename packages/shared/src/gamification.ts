import {
  localDayNumber,
  orderEvents,
  type ProgressEvent,
} from "./events";

/**
 * Pure gamification reducers (spec §8). All take "now" as a parameter (§13);
 * optional trailing params on computeXp are documented in DECISIONS D2.
 */

export const MAX_HEARTS = 5;
export const HEART_REGEN_MS = 4 * 60 * 60 * 1000;
export const LESSON_XP = 10;
export const PERFECT_BONUS_XP = 5;
export const FREEZE_EVERY_DAYS = 7;
export const MAX_FREEZES = 2;

function isCompletion(
  ev: ProgressEvent,
): ev is Extract<ProgressEvent, { kind: "lesson_completed" | "review_completed" }> {
  return ev.kind === "lesson_completed" || ev.kind === "review_completed";
}

export function computeXp(
  events: ProgressEvent[],
  now?: Date,
  tzOffsetMin?: number,
): { total: number; today: number } {
  const nowMs = (now ?? new Date(0)).getTime();
  const tz = tzOffsetMin ?? 0;
  const todayDay = localDayNumber(nowMs, tz);
  let total = 0;
  let today = 0;
  for (const ev of events) {
    if (!isCompletion(ev)) continue;
    total += ev.xp;
    // the event's own tz decides which local day it belongs to (D2)
    if (localDayNumber(Date.parse(ev.occurredAt), ev.tzOffsetMin) === todayDay) today += ev.xp;
  }
  return { total, today };
}

/**
 * Streak (R5): a device-local calendar day with ≥1 lesson/review completion
 * counts. Missing a day resets unless a banked freeze covers it. Freezes:
 * earn 1 per 7 consecutive days, bank max 2 (derived, see DECISIONS D3/D4).
 */
export function computeStreak(
  events: ProgressEvent[],
  now: Date,
  tzOffsetMin: number,
): { current: number; freezes: number; todayDone: boolean } {
  const days = [
    ...new Set(
      events
        .filter(isCompletion)
        .map((ev) => localDayNumber(Date.parse(ev.occurredAt), ev.tzOffsetMin)),
    ),
  ].sort((a, b) => a - b);

  const todayDay = localDayNumber(now.getTime(), tzOffsetMin);
  let streak = 0;
  let freezes = 0;

  const advance = (gapMissed: number): boolean => {
    // returns true if the streak survived the gap
    if (gapMissed <= 0) return true;
    if (gapMissed <= freezes) {
      freezes -= gapMissed;
      return true;
    }
    freezes = 0;
    return false;
  };

  let prev: number | null = null;
  for (const day of days) {
    if (day > todayDay) break; // ignore completions from a future local day
    if (prev === null) {
      streak = 1;
    } else {
      const survived = advance(day - prev - 1);
      streak = survived ? streak + 1 : 1;
    }
    if (streak > 0 && streak % FREEZE_EVERY_DAYS === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
    prev = day;
  }

  if (prev === null) return { current: 0, freezes: 0, todayDone: false };

  const todayDone = prev === todayDay;
  // pending gap between the last active day and today (yesterday keeps it alive)
  const missedSince = todayDay - prev - 1;
  if (missedSince > 0 && !advance(missedSince)) {
    return { current: 0, freezes, todayDone: false };
  }
  return { current: streak, freezes, todayDone };
}

/**
 * Hearts (R4): max 5, lose 1 per heart_lost, regenerate 1 per 4 hours since
 * the deficit began (computed from timestamps — nothing persisted), full
 * refill on hearts_refilled.
 */
export function computeHearts(
  events: ProgressEvent[],
  now: Date,
): { hearts: number; nextRegenAt: Date | null } {
  let hearts = MAX_HEARTS;
  let anchor: number | null = null; // time the current regen interval started

  const regenTo = (t: number) => {
    if (anchor === null || hearts >= MAX_HEARTS) return;
    const gained = Math.floor((t - anchor) / HEART_REGEN_MS);
    if (gained <= 0) return;
    hearts = Math.min(MAX_HEARTS, hearts + gained);
    anchor = hearts >= MAX_HEARTS ? null : anchor + gained * HEART_REGEN_MS;
  };

  for (const ev of orderEvents(events)) {
    const t = Date.parse(ev.occurredAt);
    if (ev.kind === "heart_lost") {
      regenTo(t);
      if (hearts > 0) hearts -= 1;
      if (anchor === null) anchor = t;
    } else if (ev.kind === "hearts_refilled") {
      hearts = MAX_HEARTS;
      anchor = null;
    }
  }

  regenTo(now.getTime());
  return {
    hearts,
    nextRegenAt: hearts < MAX_HEARTS && anchor !== null ? new Date(anchor + HEART_REGEN_MS) : null,
  };
}
