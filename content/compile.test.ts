import { describe, expect, it } from "vitest";
import { compile, type Sources } from "./compile";

/** Minimal valid sources with one 8-exercise lesson. */
function validSources(): Sources {
  const vocab = Array.from({ length: 5 }, (_, i) => ({
    id: `v${i}`,
    tl: `word${i}`,
    en: `meaning${i}`,
    root: `word${i}`,
    pos: "noun",
    stress_tl: `wórd${i}`,
    audio_ref: `v${i}`,
  }));
  const sentences = [
    {
      id: "s1",
      tl: "Kumusta ka?",
      en: "How are you?",
      register: "casual",
      gloss: [
        { w: "Kumusta", vocabId: "v0" },
        { w: "ka", vocabId: null },
      ],
      audio_ref: "s1",
    },
  ];
  const bank = ["a", "b", "c", "d", "e", "f"];
  const exercises = [
    { type: "choice", id: "e1", prompt: "p", correct: "c", distractors: ["x", "y", "z"], sentenceId: "s1", mistakeNote: null },
    { type: "translate_taps", id: "e2", sentenceId: "s1", direction: "tl_to_en", wordBank: bank, mistakeNote: null },
    { type: "listen_taps", id: "e3", sentenceId: "s1", wordBank: bank, mistakeNote: null },
    { type: "match_pairs", id: "e4", pairs: [{ vocabId: "v0" }, { vocabId: "v1" }, { vocabId: "v2" }, { vocabId: "v3" }, { vocabId: "v4" }] },
    { type: "fill_blank", id: "e5", sentenceId: "s1", blankIndex: 0, options: ["a", "b", "c", "d"], mistakeNote: null },
    { type: "choice", id: "e6", prompt: "p", correct: "c", distractors: ["x", "y", "z"], sentenceId: null, mistakeNote: null },
    { type: "choice", id: "e7", prompt: "p", correct: "c", distractors: ["x", "y", "z"], sentenceId: null, mistakeNote: null },
    { type: "choice", id: "e8", prompt: "p", correct: "c", distractors: ["x", "y", "z"], sentenceId: null, mistakeNote: null },
  ];
  return {
    course: { version: 1 },
    vocab,
    sentences,
    units: [
      {
        id: "u1",
        title: "Unit 1",
        order: 1,
        lessons: [{ id: "l1", title: "Lesson 1", order: 1, tip: null, exercises }],
      },
    ],
  };
}

type Mutable = ReturnType<typeof validSources> & {
  vocab: Record<string, unknown>[];
  sentences: Record<string, unknown>[];
  units: Array<{ lessons: Array<{ exercises: Record<string, unknown>[] }> }>;
};

describe("compile", () => {
  it("compiles valid sources into a schema-valid bundle", () => {
    const { bundle, errors } = compile(validSources());
    expect(errors).toEqual([]);
    expect(bundle).not.toBeNull();
    expect(bundle!.version).toBe(1);
    expect(Object.keys(bundle!.exercises)).toHaveLength(8);
    expect(bundle!.audio["s1"]).toBe("audio/s1.mp3");
  });

  // T6: build fails on EACH lint violation
  it("fails when a sentence has an empty gloss", () => {
    const s = validSources() as Mutable;
    s.sentences[0]!.gloss = [];
    const { bundle, errors } = compile(s);
    expect(bundle).toBeNull();
    expect(errors.some((e) => e.includes("gloss is empty"))).toBe(true);
  });

  it("fails when a sentence lacks a register", () => {
    const s = validSources() as Mutable;
    delete s.sentences[0]!.register;
    expect(compile(s).bundle).toBeNull();
  });

  it("fails when a sentence lacks an audio_ref", () => {
    const s = validSources() as Mutable;
    delete s.sentences[0]!.audio_ref;
    expect(compile(s).bundle).toBeNull();
  });

  it("fails when vocab lacks stress_tl", () => {
    const s = validSources() as Mutable;
    delete s.vocab[0]!.stress_tl;
    expect(compile(s).bundle).toBeNull();
  });

  it("fails when an exercise references a missing sentence", () => {
    const s = validSources() as Mutable;
    s.units[0]!.lessons[0]!.exercises[1]!.sentenceId = "s_ghost";
    const { bundle, errors } = compile(s);
    expect(bundle).toBeNull();
    expect(errors.some((e) => e.includes("missing sentence s_ghost"))).toBe(true);
  });

  it("fails when match_pairs references a missing vocab", () => {
    const s = validSources() as Mutable;
    (s.units[0]!.lessons[0]!.exercises[3]! as { pairs: { vocabId: string }[] }).pairs[0]!.vocabId = "v_ghost";
    const { bundle, errors } = compile(s);
    expect(bundle).toBeNull();
    expect(errors.some((e) => e.includes("missing vocab v_ghost"))).toBe(true);
  });

  it("fails when a gloss references a missing vocab", () => {
    const s = validSources() as Mutable;
    (s.sentences[0]!.gloss as { w: string; vocabId: string | null }[])[0]!.vocabId = "v_ghost";
    expect(compile(s).bundle).toBeNull();
  });

  it("fails when a lesson has fewer than 8 exercises", () => {
    const s = validSources() as Mutable;
    s.units[0]!.lessons[0]!.exercises = s.units[0]!.lessons[0]!.exercises.slice(0, 7);
    const { bundle, errors } = compile(s);
    expect(bundle).toBeNull();
    expect(errors.some((e) => e.includes("must be 8–15"))).toBe(true);
  });

  it("fails when a lesson has more than 15 exercises", () => {
    const s = validSources() as Mutable;
    const base = s.units[0]!.lessons[0]!.exercises;
    const extra = Array.from({ length: 8 }, (_, i) => ({
      ...base[5]!,
      id: `extra${i}`,
    }));
    s.units[0]!.lessons[0]!.exercises = [...base, ...extra]; // 16
    expect(compile(s).bundle).toBeNull();
  });

  it("fails on duplicate exercise ids", () => {
    const s = validSources() as Mutable;
    s.units[0]!.lessons[0]!.exercises[7]!.id = "e1";
    const { errors } = compile(s);
    expect(errors.some((e) => e.includes("duplicate id"))).toBe(true);
  });

  it("fails when fill_blank blankIndex is out of range", () => {
    const s = validSources() as Mutable;
    (s.units[0]!.lessons[0]!.exercises[4]! as { blankIndex: number }).blankIndex = 9;
    const { errors } = compile(s);
    expect(errors.some((e) => e.includes("blankIndex 9 out of range"))).toBe(true);
  });

  it("reports every violation at once, not just the first", () => {
    const s = validSources() as Mutable;
    s.sentences[0]!.gloss = [];
    s.units[0]!.lessons[0]!.exercises = s.units[0]!.lessons[0]!.exercises.slice(0, 7);
    const { errors } = compile(s);
    expect(errors.length).toBeGreaterThanOrEqual(2);
  });
});
