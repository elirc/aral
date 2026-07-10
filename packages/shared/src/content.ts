import { z } from "zod";

/** Content bundle schemas (spec §6 — normative). */

export const Vocab = z.object({
  id: z.string(),
  tl: z.string(),
  en: z.string(),
  root: z.string(),
  pos: z.enum(["noun", "verb", "adj", "adv", "particle", "pronoun", "phrase"]),
  stress_tl: z.string(), // e.g. "bángko"
  audio_ref: z.string(),
});
export type Vocab = z.infer<typeof Vocab>;

export const Sentence = z.object({
  id: z.string(),
  tl: z.string(),
  en: z.string(),
  register: z.enum(["formal", "casual", "taglish"]),
  gloss: z.array(z.object({ w: z.string(), vocabId: z.string().nullable() })), // word-aligned
  audio_ref: z.string(),
  alt: z.array(z.string()).default([]), // alternate accepted answers (§8.4, DECISIONS D15)
});
export type Sentence = z.infer<typeof Sentence>;

export const Exercise = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("choice"),
    id: z.string(),
    prompt: z.string(),
    correct: z.string(),
    distractors: z.array(z.string()).length(3),
    sentenceId: z.string().nullable(),
    mistakeNote: z.string().nullable(),
  }),
  z.object({
    type: z.literal("translate_taps"),
    id: z.string(),
    sentenceId: z.string(),
    direction: z.enum(["tl_to_en", "en_to_tl"]),
    wordBank: z.array(z.string()).min(6),
    mistakeNote: z.string().nullable(),
  }),
  z.object({
    type: z.literal("listen_taps"),
    id: z.string(),
    sentenceId: z.string(),
    wordBank: z.array(z.string()).min(6),
    mistakeNote: z.string().nullable(),
  }),
  z.object({
    type: z.literal("match_pairs"),
    id: z.string(),
    pairs: z.array(z.object({ vocabId: z.string() })).length(5),
  }),
  z.object({
    type: z.literal("fill_blank"),
    id: z.string(),
    sentenceId: z.string(),
    blankIndex: z.number().int(),
    options: z.array(z.string()).length(4),
    mistakeNote: z.string().nullable(),
  }),
]);
export type Exercise = z.infer<typeof Exercise>;

export const Bundle = z.object({
  version: z.number().int(), // monotonically increasing
  course: z.literal("en-tl"),
  units: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      order: z.number().int(),
      lessons: z.array(
        z.object({
          id: z.string(),
          title: z.string(),
          order: z.number().int(),
          tip: z.object({ title: z.string(), body_md: z.string() }).nullable(),
          exerciseIds: z.array(z.string()).min(8).max(15),
        }),
      ),
    }),
  ),
  exercises: z.record(z.string(), Exercise), // keyed by id
  sentences: z.record(z.string(), Sentence),
  vocab: z.record(z.string(), Vocab),
  audio: z.record(z.string(), z.string()), // audio_ref -> relative file path
});
export type Bundle = z.infer<typeof Bundle>;

export type BundleLesson = Bundle["units"][number]["lessons"][number];

/** Items (vocab + sentence ids) a lesson introduces, for SRS seeding (§9). */
export function lessonItems(
  bundle: Bundle,
  lessonId: string,
): { vocabIds: string[]; sentenceIds: string[] } {
  const vocabIds = new Set<string>();
  const sentenceIds = new Set<string>();
  for (const unit of bundle.units) {
    for (const lesson of unit.lessons) {
      if (lesson.id !== lessonId) continue;
      for (const exId of lesson.exerciseIds) {
        const ex = bundle.exercises[exId];
        if (!ex) continue;
        if (ex.type === "match_pairs") {
          for (const p of ex.pairs) vocabIds.add(p.vocabId);
        } else if (ex.sentenceId) {
          const s = bundle.sentences[ex.sentenceId];
          if (s) {
            sentenceIds.add(s.id);
            for (const g of s.gloss) if (g.vocabId) vocabIds.add(g.vocabId);
          }
        }
      }
    }
  }
  return { vocabIds: [...vocabIds].sort(), sentenceIds: [...sentenceIds].sort() };
}
