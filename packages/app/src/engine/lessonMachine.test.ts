import { describe, expect, it } from "vitest";
import {
  initialMachine,
  isPerfect,
  transition,
  type Machine,
  type MachineAction,
} from "./lessonMachine";

function play(actions: MachineAction[], from: Machine = initialMachine): Machine {
  return actions.reduce(transition, from);
}

const start: MachineAction = { type: "START", totalExercises: 2, hearts: 5 };

describe("lessonMachine transitions (100% coverage, C1)", () => {
  it("idle -> presenting(0) on START", () => {
    const m = play([start]);
    expect(m.state).toEqual({ tag: "presenting", index: 0 });
    expect(m.ctx.heartsRemaining).toBe(5);
  });

  it("START with zero exercises is rejected", () => {
    expect(play([{ type: "START", totalExercises: 0, hearts: 5 }])).toEqual(initialMachine);
  });

  it("presenting -> grading -> feedback(correct) -> presenting(next)", () => {
    let m = play([start, { type: "SUBMIT" }]);
    expect(m.state.tag).toBe("grading");
    m = transition(m, { type: "GRADED", correct: true });
    expect(m.state).toEqual({ tag: "feedback", index: 0, correct: true });
    expect(m.ctx.heartsRemaining).toBe(5);
    m = transition(m, { type: "CONTINUE" });
    expect(m.state).toEqual({ tag: "presenting", index: 1 });
  });

  it("wrong answer costs a heart and counts a mistake", () => {
    const m = play([start, { type: "SUBMIT" }, { type: "GRADED", correct: false }]);
    expect(m.ctx.heartsRemaining).toBe(4);
    expect(m.ctx.mistakes).toBe(1);
  });

  it("free (practice) sessions never lose hearts", () => {
    const m = play([
      { type: "START", totalExercises: 2, hearts: 0, free: true },
      { type: "SUBMIT" },
      { type: "GRADED", correct: false },
      { type: "CONTINUE" },
    ]);
    expect(m.ctx.heartsRemaining).toBe(0);
    expect(m.state.tag).toBe("presenting"); // not ended by hearts
  });

  it("last exercise -> summary(completed)", () => {
    const m = play([
      start,
      { type: "SUBMIT" },
      { type: "GRADED", correct: true },
      { type: "CONTINUE" },
      { type: "SUBMIT" },
      { type: "GRADED", correct: true },
      { type: "CONTINUE" },
    ]);
    expect(m.state).toEqual({ tag: "summary", completed: true, endedByHearts: false });
    expect(isPerfect(m)).toBe(true);
  });

  it("completed-with-mistakes is not perfect", () => {
    const m = play([
      { type: "START", totalExercises: 1, hearts: 5 },
      { type: "SUBMIT" },
      { type: "GRADED", correct: false },
      { type: "CONTINUE" },
    ]);
    expect(m.state).toEqual({ tag: "summary", completed: true, endedByHearts: false });
    expect(isPerfect(m)).toBe(false);
  });

  it("reaching 0 hearts ends the session at CONTINUE (R3)", () => {
    const m = play([
      { type: "START", totalExercises: 5, hearts: 1 },
      { type: "SUBMIT" },
      { type: "GRADED", correct: false },
      { type: "CONTINUE" },
    ]);
    expect(m.state).toEqual({ tag: "summary", completed: false, endedByHearts: true });
  });

  it("ABORT from any active state goes to summary(not completed)", () => {
    for (const actions of [
      [start],
      [start, { type: "SUBMIT" } as const],
      [start, { type: "SUBMIT" } as const, { type: "GRADED", correct: true } as const],
    ]) {
      const m = transition(play(actions), { type: "ABORT" });
      expect(m.state).toEqual({ tag: "summary", completed: false, endedByHearts: false });
    }
  });

  it("START restarts from summary", () => {
    const done = play([
      { type: "START", totalExercises: 1, hearts: 5 },
      { type: "SUBMIT" },
      { type: "GRADED", correct: true },
      { type: "CONTINUE" },
    ]);
    const restarted = transition(done, start);
    expect(restarted.state).toEqual({ tag: "presenting", index: 0 });
    expect(restarted.ctx.mistakes).toBe(0);
  });

  it("invalid (state, action) pairs are no-ops", () => {
    const idleNoops: MachineAction[] = [
      { type: "SUBMIT" },
      { type: "GRADED", correct: true },
      { type: "CONTINUE" },
      { type: "ABORT" },
    ];
    for (const a of idleNoops) expect(transition(initialMachine, a)).toEqual(initialMachine);

    const presenting = play([start]);
    expect(transition(presenting, { type: "GRADED", correct: true })).toEqual(presenting);
    expect(transition(presenting, { type: "CONTINUE" })).toEqual(presenting);
    expect(transition(presenting, start)).toEqual(presenting); // no restart mid-session

    const grading = play([start, { type: "SUBMIT" }]);
    expect(transition(grading, { type: "SUBMIT" })).toEqual(grading);
    expect(transition(grading, { type: "CONTINUE" })).toEqual(grading);

    const feedback = play([start, { type: "SUBMIT" }, { type: "GRADED", correct: true }]);
    expect(transition(feedback, { type: "SUBMIT" })).toEqual(feedback);
    expect(transition(feedback, { type: "GRADED", correct: false })).toEqual(feedback);

    const summary = transition(feedback, { type: "ABORT" });
    expect(transition(summary, { type: "SUBMIT" })).toEqual(summary);
    expect(transition(summary, { type: "ABORT" })).toEqual(summary);
  });
});
