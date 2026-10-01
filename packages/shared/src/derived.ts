import type { Bundle } from "./content";
import { lessonItems } from "./content";
import { firstEventsById, orderEvents, type ProgressEvent } from "./events";
import { computeHearts, computeStreak, computeXp } from "./gamification";
import { computeSrsState, type SrsState } from "./srs";

/**
 * The full derived-state snapshot the client caches (spec §7 E2). Everything
 * here is a pure function of (events, now) — rebuildable from scratch.
 */
export interface DerivedState {
  xp: { total: number; today: number };
  streak: { current: number; freezes: number; todayDone: boolean };
  hearts: { hearts: number; nextRegenAt: Date | null };
  srs: SrsState;
  /** lessonIds with ≥1 non-practice completion (unlock logic, R2) */
  completedLessonIds: string[];
  /** settings key -> value from settings_changed events (last-write-wins in event order, D13) */
  settings: Record<string, string>;
  lastAppliedEventId: string | null;
}

export function rebuildDerivedState(
  events: ProgressEvent[],
  now: Date,
  tzOffsetMin: number,
  bundle: Bundle | null,
): DerivedState {
  const ordered = orderEvents(firstEventsById(events));
  const completed = new Set<string>();
  const settings: Record<string, string> = {};
  for (const ev of ordered) {
    if (ev.kind === "lesson_completed") completed.add(ev.lessonId);
    if (ev.kind === "settings_changed") settings[ev.key] = ev.value;
  }
  return {
    xp: computeXp(ordered, now, tzOffsetMin),
    streak: computeStreak(ordered, now, tzOffsetMin),
    hearts: computeHearts(ordered, now),
    srs: bundle ? computeSrsState(ordered, (lessonId) => lessonItems(bundle, lessonId)) : {},
    completedLessonIds: [...completed].sort(),
    settings,
    lastAppliedEventId: ordered.length > 0 ? ordered[ordered.length - 1]!.id : null,
  };
}
