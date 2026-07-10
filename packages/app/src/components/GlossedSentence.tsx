import { useEffect, useRef, useState } from "react";
import type { Bundle, Sentence } from "@aral/shared";
import { playRef } from "@/lib/audio";
import { useSetting } from "@/lib/settings";

/**
 * Tap-to-gloss (R7): every rendered Tagalog sentence uses this. Tapping a
 * glossed word shows word, root, English gloss, stress-marked form, audio.
 */
export function GlossedSentence({
  bundle,
  sentence,
  className = "",
}: {
  bundle: Bundle;
  sentence: Sentence;
  className?: string;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const showStress = useSetting("stress_marks", "on") === "on";
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpenIndex(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  return (
    <span ref={ref} className={`relative inline-block ${className}`}>
      {sentence.gloss.map((g, i) => {
        const vocab = g.vocabId ? bundle.vocab[g.vocabId] : undefined;
        return (
          <span key={i} className="relative">
            <button
              type="button"
              className={`min-h-0 rounded px-0.5 text-inherit ${
                vocab ? "underline decoration-dotted decoration-gray-400 underline-offset-4" : ""
              }`}
              onClick={() => vocab && setOpenIndex(openIndex === i ? null : i)}
            >
              {g.w}
            </button>
            {openIndex === i && vocab && (
              <span className="absolute left-1/2 top-full z-20 mt-1 block w-56 -translate-x-1/2 rounded-xl border-2 border-gray-200 bg-white p-3 text-left text-sm shadow-lg">
                <span className="flex items-center gap-2">
                  <span className="text-base font-bold">
                    {showStress ? vocab.stress_tl : vocab.tl}
                  </span>
                  <button
                    type="button"
                    aria-label="play word audio"
                    className="min-h-0 rounded-lg bg-sky-500 px-2 py-1 text-white"
                    onClick={() => playRef(bundle, vocab.audio_ref)}
                  >
                    🔊
                  </button>
                </span>
                <span className="block text-gray-700">{vocab.en}</span>
                <span className="block text-xs text-gray-400">
                  root: {vocab.root} · {vocab.pos}
                </span>
              </span>
            )}
            {i < sentence.gloss.length - 1 ? " " : ""}
          </span>
        );
      })}
    </span>
  );
}
