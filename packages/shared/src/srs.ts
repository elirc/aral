import {
  dateStringToDayNumber,
  dayNumberToDateString,
  localDayNumber,
  orderEvents,
  type ProgressEvent,
  type ReviewGrade,
} from "./events";

/**
 * SM-2-lite spaced repetition (spec §9 — implement exactly this, not FSRS).
 * State per item: interval (days), ease, due (YYYY-MM-DD, device-local).
 * `reps` counts grades applied, needed to distinguish new items (DECISIONS D5).
 */
export interface SrsItemState {
  interval: number; // days
  ease: number;
  due: string; // local date YYYY-MM-DD
  reps: number;
}

export type SrsState = Record<string, SrsItemState>; // key: "vocab:<id>" | "sentence:<id>"

export const INITIAL_EASE = 2.5;
export const MIN_EASE = 1.3;

export function srsItemKey(itemType: "vocab" | "sentence", itemId: string): string {
  return `${itemType}:${itemId}`;
}

/** Apply one grade (§9 formulas, exact). `gradedDay` is the event's local day number. */
export function applyGrade(
  state: SrsItemState,
  grade: ReviewGrade,
  gradedDay: number,
): SrsItemState {
  let { interval, ease } = state;
  switch (grade) {
    case "again":
      interval = 0; // due today
      ease = Math.max(MIN_EASE, ease - 0.2);
      break;
    case "hard":
      interval = Math.max(1, Math.round(interval * 1.2));
      ease = Math.max(MIN_EASE, ease - 0.15);
      break;
    case "good":
      interval = interval === 0 ? 1 : Math.round(interval * ease);
      break;
    case "easy":
      interval = interval === 0 ? 3 : Math.round(interval * ease * 1.3);
      ease = ease + 0.15;
      break;
  }
  return {
    interval,
    ease,
    due: dayNumberToDateString(gradedDay + interval),
    reps: state.reps + 1,
  };
}

/**
 * Build SRS state from the event log. lesson_completed introduces every
 * vocab/sentence in that lesson that has no state yet, due tomorrow (D14);
 * review_graded applies the §9 formulas.
 */
export function computeSrsState(
  events: ProgressEvent[],
  getLessonItems: (lessonId: string) => { vocabIds: string[]; sentenceIds: string[] },
): SrsState {
  const state: SrsState = {};
  for (const ev of orderEvents(events)) {
    const day = localDayNumber(Date.parse(ev.occurredAt), ev.tzOffsetMin);
    if (ev.kind === "lesson_completed") {
      const { vocabIds, sentenceIds } = getLessonItems(ev.lessonId);
      for (const key of [
        ...vocabIds.map((id) => srsItemKey("vocab", id)),
        ...sentenceIds.map((id) => srsItemKey("sentence", id)),
      ]) {
        if (!state[key]) {
          state[key] = {
            interval: 0,
            ease: INITIAL_EASE,
            due: dayNumberToDateString(day + 1),
            reps: 0,
          };
        }
      }
    } else if (ev.kind === "review_graded") {
      const key = srsItemKey(ev.itemType, ev.itemId);
      const item = state[key] ?? {
        interval: 0,
        ease: INITIAL_EASE,
        due: dayNumberToDateString(day),
        reps: 0,
      };
      state[key] = applyGrade(item, ev.grade, day);
    }
  }
  return state;
}

/**
 * Up to `limit` due items: most-overdue graded items first, then new items
 * (reps = 0); ties broken by key lexicographic. Deterministic (D5/D6).
 */
export function selectDueItems(
  state: SrsState,
  now: Date,
  limit = 20,
  tzOffsetMin = 0,
): string[] {
  const today = localDayNumber(now.getTime(), tzOffsetMin);
  const due = Object.entries(state).filter(([, s]) => dateStringToDayNumber(s.due) <= today);
  const graded = due
    .filter(([, s]) => s.reps > 0)
    .sort(([ka, a], [kb, b]) => {
      const overdueDiff = dateStringToDayNumber(a.due) - dateStringToDayNumber(b.due);
      if (overdueDiff !== 0) return overdueDiff; // earlier due = more overdue first
      return ka < kb ? -1 : 1;
    });
  const fresh = due.filter(([, s]) => s.reps === 0).sort(([ka], [kb]) => (ka < kb ? -1 : 1));
  return [...graded, ...fresh].slice(0, limit).map(([key]) => key);
}
