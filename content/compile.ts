import { Bundle, Exercise, Sentence, Vocab } from "@aral/shared";
import { z } from "zod";

/**
 * Pure compile/lint step (spec §6), separated from the CLI so every lint
 * violation is unit-testable (T6). Input mirrors the YAML sources.
 */

export const CourseMeta = z.object({ version: z.number().int().positive() });

export interface Sources {
  course: unknown; // course.yaml
  vocab: unknown; // vocab.yaml (array)
  sentences: unknown; // sentences.yaml (array)
  units: unknown[]; // units/*.yaml, each: unit with lessons[{..., exercises: Exercise[]}]
}

const AuthoredUnit = z.object({
  id: z.string(),
  title: z.string(),
  order: z.number().int(),
  lessons: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      order: z.number().int(),
      tip: z.object({ title: z.string(), body_md: z.string() }).nullable(),
      exercises: z.array(Exercise),
    }),
  ),
});

export function compile(sources: Sources): { bundle: Bundle | null; errors: string[] } {
  const errors: string[] = [];

  const course = CourseMeta.safeParse(sources.course);
  if (!course.success) errors.push(`course.yaml: ${flatten(course.error)}`);

  const vocabList = z.array(Vocab).safeParse(sources.vocab);
  if (!vocabList.success) errors.push(`vocab.yaml: ${flatten(vocabList.error)}`);

  const sentenceList = z.array(Sentence).safeParse(sources.sentences);
  if (!sentenceList.success) errors.push(`sentences.yaml: ${flatten(sentenceList.error)}`);

  const units: z.infer<typeof AuthoredUnit>[] = [];
  sources.units.forEach((raw, i) => {
    const parsed = AuthoredUnit.safeParse(raw);
    if (!parsed.success) errors.push(`unit[${i}]: ${flatten(parsed.error)}`);
    else units.push(parsed.data);
  });

  if (errors.length > 0) return { bundle: null, errors };

  const vocab = Object.fromEntries(vocabList.data!.map((v) => [v.id, v]));
  const sentences = Object.fromEntries(sentenceList.data!.map((s) => [s.id, s]));
  const exercises: Record<string, Exercise> = {};

  // §6 lints — collect EVERY violation before failing
  for (const s of sentenceList.data!) {
    if (s.gloss.length === 0) errors.push(`sentence ${s.id}: gloss is empty`);
    if (!s.audio_ref) errors.push(`sentence ${s.id}: audio_ref is empty`);
    for (const g of s.gloss) {
      if (g.vocabId && !vocab[g.vocabId])
        errors.push(`sentence ${s.id}: gloss word "${g.w}" references missing vocab ${g.vocabId}`);
    }
  }
  for (const v of vocabList.data!) {
    if (!v.stress_tl) errors.push(`vocab ${v.id}: stress_tl is empty`);
    if (!v.audio_ref) errors.push(`vocab ${v.id}: audio_ref is empty`);
  }

  for (const unit of units) {
    for (const lesson of unit.lessons) {
      if (lesson.exercises.length < 8 || lesson.exercises.length > 15)
        errors.push(
          `lesson ${lesson.id}: has ${lesson.exercises.length} exercises (must be 8–15)`,
        );
      for (const ex of lesson.exercises) {
        if (exercises[ex.id]) errors.push(`exercise ${ex.id}: duplicate id`);
        exercises[ex.id] = ex;
        const sentenceId = "sentenceId" in ex ? ex.sentenceId : null;
        if (sentenceId && !sentences[sentenceId])
          errors.push(`exercise ${ex.id}: references missing sentence ${sentenceId}`);
        if (ex.type === "match_pairs") {
          for (const p of ex.pairs)
            if (!vocab[p.vocabId]) errors.push(`exercise ${ex.id}: references missing vocab ${p.vocabId}`);
        }
        if (ex.type === "fill_blank" && sentenceId && sentences[sentenceId]) {
          const words = sentences[sentenceId]!.tl.split(/\s+/);
          if (ex.blankIndex < 0 || ex.blankIndex >= words.length)
            errors.push(`exercise ${ex.id}: blankIndex ${ex.blankIndex} out of range for sentence ${sentenceId}`);
        }
      }
    }
  }

  if (errors.length > 0) return { bundle: null, errors };

  const audio: Record<string, string> = {};
  for (const v of vocabList.data!) audio[v.audio_ref] = `audio/${v.audio_ref}.mp3`;
  for (const s of sentenceList.data!) audio[s.audio_ref] = `audio/${s.audio_ref}.mp3`;

  const bundle: Bundle = {
    version: course.data!.version,
    course: "en-tl",
    units: units
      .sort((a, b) => a.order - b.order)
      .map((u) => ({
        id: u.id,
        title: u.title,
        order: u.order,
        lessons: u.lessons
          .sort((a, b) => a.order - b.order)
          .map((l) => ({
            id: l.id,
            title: l.title,
            order: l.order,
            tip: l.tip,
            exerciseIds: l.exercises.map((e) => e.id),
          })),
      })),
    exercises,
    sentences,
    vocab,
    audio,
  };

  // final self-check against the normative schema
  const check = Bundle.safeParse(bundle);
  if (!check.success) return { bundle: null, errors: [flatten(check.error)] };
  return { bundle: check.data, errors: [] };
}

function flatten(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
}
