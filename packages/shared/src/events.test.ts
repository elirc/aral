import { describe, expect, it } from "vitest";
import { ProgressEvent, orderEvents } from "./events";
import { Bundle, Exercise, Sentence, Vocab } from "./content";

const valid = {
  id: "3f8a1c2e-9b4d-4e6f-8a2b-1c3d5e7f9a0b",
  deviceId: "dev-1",
  occurredAt: "2026-07-09T10:00:00+08:00",
  tzOffsetMin: 480,
};

describe("ProgressEvent schema", () => {
  it("accepts every valid kind", () => {
    const events = [
      { ...valid, kind: "lesson_completed", lessonId: "l1", perfect: true, xp: 15 },
      { ...valid, kind: "review_completed", itemCount: 20, xp: 10 },
      { ...valid, kind: "review_graded", itemType: "vocab", itemId: "v1", grade: "good" },
      { ...valid, kind: "heart_lost" },
      { ...valid, kind: "hearts_refilled", source: "review" },
      { ...valid, kind: "streak_freeze_earned" },
      { ...valid, kind: "settings_changed", key: "stress_marks", value: "off" },
    ];
    for (const ev of events) expect(ProgressEvent.safeParse(ev).success).toBe(true);
  });

  // ≥10 negative cases (T2 acceptance)
  const negatives: Array<[string, unknown]> = [
    ["non-uuid id", { ...valid, id: "not-a-uuid", kind: "heart_lost" }],
    ["missing deviceId", { ...valid, deviceId: undefined, kind: "heart_lost" }],
    ["non-ISO occurredAt", { ...valid, occurredAt: "yesterday", kind: "heart_lost" }],
    ["fractional tzOffsetMin", { ...valid, tzOffsetMin: 5.5, kind: "heart_lost" }],
    ["unknown kind", { ...valid, kind: "coins_earned" }],
    ["lesson_completed without lessonId", { ...valid, kind: "lesson_completed", perfect: true, xp: 10 }],
    ["lesson_completed with string xp", { ...valid, kind: "lesson_completed", lessonId: "l1", perfect: false, xp: "10" }],
    ["review_graded with invalid grade", { ...valid, kind: "review_graded", itemType: "vocab", itemId: "v1", grade: "meh" }],
    ["review_graded with invalid itemType", { ...valid, kind: "review_graded", itemType: "verb", itemId: "v1", grade: "good" }],
    ["hearts_refilled with invalid source", { ...valid, kind: "hearts_refilled", source: "cheat" }],
    ["settings_changed with numeric value", { ...valid, kind: "settings_changed", key: "k", value: 1 }],
    ["review_completed with float itemCount", { ...valid, kind: "review_completed", itemCount: 1.5, xp: 10 }],
  ];
  it.each(negatives)("rejects %s", (_name, fixture) => {
    expect(ProgressEvent.safeParse(fixture).success).toBe(false);
  });
});

describe("content schemas", () => {
  const vocab = {
    id: "v1", tl: "banko", en: "bank", root: "banko", pos: "noun",
    stress_tl: "bángko", audio_ref: "v1",
  };
  const sentence = {
    id: "s1", tl: "Kumusta ka?", en: "How are you?", register: "casual",
    gloss: [{ w: "Kumusta", vocabId: "v1" }, { w: "ka", vocabId: null }],
    audio_ref: "s1",
  };

  it("accepts valid vocab/sentence and defaults alt to []", () => {
    expect(Vocab.safeParse(vocab).success).toBe(true);
    const parsed = Sentence.parse(sentence);
    expect(parsed.alt).toEqual([]);
  });

  const vocabNegatives: Array<[string, unknown]> = [
    ["vocab with bad pos", { ...vocab, pos: "interjection" }],
    ["vocab missing stress_tl", { ...vocab, stress_tl: undefined }],
  ];
  it.each(vocabNegatives)("rejects %s", (_name, fixture) => {
    expect(Vocab.safeParse(fixture).success).toBe(false);
  });

  const sentenceNegatives: Array<[string, unknown]> = [
    ["sentence with bad register", { ...sentence, register: "slang" }],
    ["sentence with malformed gloss", { ...sentence, gloss: [{ word: "x" }] }],
  ];
  it.each(sentenceNegatives)("rejects %s", (_name, fixture) => {
    expect(Sentence.safeParse(fixture).success).toBe(false);
  });

  const exerciseNegatives: Array<[string, unknown]> = [
    ["choice with 2 distractors", { type: "choice", id: "e", prompt: "p", correct: "c", distractors: ["a", "b"], sentenceId: null, mistakeNote: null }],
    ["translate_taps with 5-word bank", { type: "translate_taps", id: "e", sentenceId: "s1", direction: "tl_to_en", wordBank: ["a", "b", "c", "d", "e"], mistakeNote: null }],
    ["match_pairs with 4 pairs", { type: "match_pairs", id: "e", pairs: [{ vocabId: "1" }, { vocabId: "2" }, { vocabId: "3" }, { vocabId: "4" }] }],
    ["fill_blank with 3 options", { type: "fill_blank", id: "e", sentenceId: "s1", blankIndex: 0, options: ["a", "b", "c"], mistakeNote: null }],
  ];
  it.each(exerciseNegatives)("rejects %s", (_name, fixture) => {
    expect(Exercise.safeParse(fixture).success).toBe(false);
  });

  it("rejects a bundle with a lesson under 8 exercises", () => {
    const bundle = {
      version: 1, course: "en-tl",
      units: [{ id: "u1", title: "U", order: 1, lessons: [{ id: "l1", title: "L", order: 1, tip: null, exerciseIds: ["e1"] }] }],
      exercises: {}, sentences: {}, vocab: {}, audio: {},
    };
    expect(Bundle.safeParse(bundle).success).toBe(false);
  });

  it("rejects a bundle for the wrong course", () => {
    const bundle = { version: 1, course: "en-es", units: [], exercises: {}, sentences: {}, vocab: {}, audio: {} };
    expect(Bundle.safeParse(bundle).success).toBe(false);
  });
});

describe("orderEvents", () => {
  it("orders by occurredAt then id lexicographic (E4)", () => {
    const a = { id: "b", occurredAt: "2026-07-09T10:00:00Z" };
    const b = { id: "a", occurredAt: "2026-07-09T10:00:00Z" };
    const c = { id: "z", occurredAt: "2026-07-09T09:00:00Z" };
    expect(orderEvents([a, b, c]).map((e) => e.id)).toEqual(["z", "a", "b"]);
  });
});
