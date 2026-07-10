import type { Sentence } from "./content";

export type Direction = "tl_to_en" | "en_to_tl";

/**
 * Sentence ids where ng/nang are interchangeable for grading (spec §8).
 * Populated by the content build later; empty for now.
 */
export const NG_NANG_SENTENCE_IDS: string[] = [];

/**
 * normalize (spec §8): lowercase, trim, collapse spaces, strip .,!? — keep
 * hyphens. Also NFC-normalizes unicode so composed/decomposed forms match.
 */
export function normalize(answer: string): string {
  return answer
    .normalize("NFC")
    .toLowerCase()
    .replace(/[.,!?]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Canonical comparison form: hyphen ≡ space (DECISIONS D9), optional ng ≡ nang. */
function canonical(text: string, ngNang: boolean): string {
  let s = normalize(text).replace(/-/g, " ").replace(/\s+/g, " ").trim();
  if (ngNang) {
    s = s
      .split(" ")
      .map((w) => (w === "nang" ? "ng" : w))
      .join(" ");
  }
  return s;
}

/**
 * Grade a tapped-token answer against the sentence's target side (§8.4):
 * correct iff canonical tokens equal the canonical target or any alt entry.
 */
export function grade(
  userTokens: string[],
  sentence: Sentence,
  direction: Direction,
): { correct: boolean } {
  const ngNang = NG_NANG_SENTENCE_IDS.includes(sentence.id);
  const given = canonical(userTokens.join(" "), ngNang);
  const targets = [direction === "tl_to_en" ? sentence.en : sentence.tl, ...(sentence.alt ?? [])];
  return { correct: targets.some((t) => canonical(t, ngNang) === given) };
}
