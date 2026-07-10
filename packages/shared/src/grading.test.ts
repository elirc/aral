import { afterEach, describe, expect, it } from "vitest";
import { grade, NG_NANG_SENTENCE_IDS, normalize } from "./grading";
import type { Sentence } from "./content";

function sentence(partial: Partial<Sentence> = {}): Sentence {
  return {
    id: "s1",
    tl: "Kumusta ka?",
    en: "How are you?",
    register: "casual",
    gloss: [],
    audio_ref: "s1",
    alt: [],
    ...partial,
  };
}

describe("normalize", () => {
  const cases: Array<[string, string]> = [
    ["  Kumusta,  KA?! ", "kumusta ka"],
    ["araw-araw", "araw-araw"], // hyphens kept (§8)
    ["a  b\tc", "a b c"],
    ["Mabuti.", "mabuti"],
  ];
  it.each(cases)("normalize(%j) -> %j", (input, expected) => {
    expect(normalize(input)).toBe(expected);
  });

  it("NFC-normalizes unicode (composed == decomposed)", () => {
    const composed = "bángko"; // U+00E1
    const decomposed = "bángko"; // a + combining acute
    expect(normalize(decomposed)).toBe(normalize(composed));
  });
});

describe("grade", () => {
  afterEach(() => {
    NG_NANG_SENTENCE_IDS.length = 0; // reset the flag list between tests
  });

  it("accepts exact tokens against the direction's target", () => {
    expect(grade(["How", "are", "you"], sentence(), "tl_to_en").correct).toBe(true);
    expect(grade(["Kumusta", "ka"], sentence(), "en_to_tl").correct).toBe(true);
  });

  it("rejects wrong answers", () => {
    expect(grade(["Good", "morning"], sentence(), "tl_to_en").correct).toBe(false);
  });

  it("treats hyphen and space forms as equal", () => {
    const s = sentence({ tl: "Araw-araw kumakain ako.", en: "I eat every day." });
    expect(grade(["Araw", "araw", "kumakain", "ako"], s, "en_to_tl").correct).toBe(true);
    expect(grade(["Araw-araw", "kumakain", "ako"], s, "en_to_tl").correct).toBe(true);
  });

  it("accepts alt answers", () => {
    const s = sentence({ alt: ["How are you doing?"] });
    expect(grade(["How", "are", "you", "doing"], s, "tl_to_en").correct).toBe(true);
  });

  it("accepts ng/nang ONLY for flagged sentence ids", () => {
    const s = sentence({ id: "sx", tl: "Kumain siya nang mabilis.", en: "He ate quickly." });
    expect(grade(["Kumain", "siya", "ng", "mabilis"], s, "en_to_tl").correct).toBe(false);
    NG_NANG_SENTENCE_IDS.push("sx");
    expect(grade(["Kumain", "siya", "ng", "mabilis"], s, "en_to_tl").correct).toBe(true);
    expect(grade(["Kumain", "siya", "nang", "mabilis"], s, "en_to_tl").correct).toBe(true);
  });

  it("does not rewrite ng/nang inside words even when flagged", () => {
    const s = sentence({ id: "sy", tl: "Nangako siya.", en: "He promised." });
    NG_NANG_SENTENCE_IDS.push("sy");
    expect(grade(["Nangako", "siya"], s, "en_to_tl").correct).toBe(true);
  });

  it("is case/punctuation/unicode insensitive", () => {
    const s = sentence({ tl: "Magandá!", en: "Beautiful!" });
    expect(grade(["magandá"], s, "en_to_tl").correct).toBe(true);
  });
});
