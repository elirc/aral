/**
 * Lesson session state machine (spec C1). Hand-rolled, pure transition
 * function; the React hook wrapper lives in useLessonSession.ts.
 *
 * idle → presenting(i) → grading(i) → feedback(i) → presenting(i+1) | summary
 * Running out of hearts ends the session (summary with endedByHearts).
 */

export type MachineState =
  | { tag: "idle" }
  | { tag: "presenting"; index: number }
  | { tag: "grading"; index: number }
  | { tag: "feedback"; index: number; correct: boolean }
  | { tag: "summary"; completed: boolean; endedByHearts: boolean };

export interface MachineContext {
  totalExercises: number;
  heartsRemaining: number;
  mistakes: number;
  /** practice sessions (heartsRemaining = Infinity conceptually) use free = true */
  free: boolean;
}

export type MachineAction =
  | { type: "START"; totalExercises: number; hearts: number; free?: boolean }
  | { type: "SUBMIT" }
  | { type: "GRADED"; correct: boolean }
  | { type: "CONTINUE" }
  | { type: "ABORT" };

export interface Machine {
  state: MachineState;
  ctx: MachineContext;
}

export const initialMachine: Machine = {
  state: { tag: "idle" },
  ctx: { totalExercises: 0, heartsRemaining: 0, mistakes: 0, free: false },
};

/** Pure transition. Invalid (state, action) pairs return the machine unchanged. */
export function transition(m: Machine, action: MachineAction): Machine {
  const { state, ctx } = m;
  switch (action.type) {
    case "START": {
      if (state.tag !== "idle" && state.tag !== "summary") return m;
      if (action.totalExercises <= 0) return m;
      return {
        state: { tag: "presenting", index: 0 },
        ctx: {
          totalExercises: action.totalExercises,
          heartsRemaining: action.hearts,
          mistakes: 0,
          free: action.free ?? false,
        },
      };
    }
    case "SUBMIT": {
      if (state.tag !== "presenting") return m;
      return { state: { tag: "grading", index: state.index }, ctx };
    }
    case "GRADED": {
      if (state.tag !== "grading") return m;
      const mistakes = ctx.mistakes + (action.correct ? 0 : 1);
      const heartsRemaining =
        action.correct || ctx.free ? ctx.heartsRemaining : Math.max(0, ctx.heartsRemaining - 1);
      return {
        state: { tag: "feedback", index: state.index, correct: action.correct },
        ctx: { ...ctx, mistakes, heartsRemaining },
      };
    }
    case "CONTINUE": {
      if (state.tag !== "feedback") return m;
      if (!ctx.free && ctx.heartsRemaining <= 0) {
        return { state: { tag: "summary", completed: false, endedByHearts: true }, ctx };
      }
      const next = state.index + 1;
      if (next >= ctx.totalExercises) {
        return { state: { tag: "summary", completed: true, endedByHearts: false }, ctx };
      }
      return { state: { tag: "presenting", index: next }, ctx };
    }
    case "ABORT": {
      if (state.tag === "idle" || state.tag === "summary") return m;
      return { state: { tag: "summary", completed: false, endedByHearts: false }, ctx };
    }
  }
}

export function isPerfect(m: Machine): boolean {
  return m.state.tag === "summary" && m.state.completed && m.ctx.mistakes === 0;
}
