import { useState } from "react";
import { grade, type Bundle, type Exercise } from "@aral/shared";
import { playRef } from "@/lib/audio";
import { GlossedSentence } from "../GlossedSentence";
import { CheckButton } from "./ChoiceEx";

type Taps = Extract<Exercise, { type: "translate_taps" | "listen_taps" }>;

/** translate_taps + listen_taps: build the answer by tapping word chips. */
export function TapsEx({
  exercise,
  bundle,
  onGrade,
  disabled,
}: {
  exercise: Taps;
  bundle: Bundle;
  onGrade: (correct: boolean) => void;
  disabled: boolean;
}) {
  const [picked, setPicked] = useState<number[]>([]);
  const sentence = bundle.sentences[exercise.sentenceId];
  if (!sentence) return <p className="text-red-500">Missing sentence {exercise.sentenceId}</p>;

  const isListen = exercise.type === "listen_taps";
  // listen taps rebuild the Tagalog sentence; translate depends on direction
  const direction = isListen ? "en_to_tl" : exercise.direction;
  const tokens = picked.map((i) => exercise.wordBank[i]!);

  return (
    <div>
      {isListen ? (
        <>
          <p className="mb-3 text-xl font-bold">Tap what you hear</p>
          <button
            className="mb-4 rounded-xl bg-sky-500 px-5 py-3 text-xl text-white"
            onClick={() => playRef(bundle, sentence.audio_ref)}
          >
            🔊 Play
          </button>
        </>
      ) : (
        <>
          <p className="mb-3 text-xl font-bold">
            {direction === "tl_to_en" ? "Translate to English" : "Translate to Tagalog"}
          </p>
          <p className="mb-4 text-lg">
            {direction === "tl_to_en" ? (
              <>
                <button
                  className="mr-2 min-h-0 rounded-lg bg-sky-500 px-2 py-1 text-white"
                  aria-label="play sentence audio"
                  onClick={() => playRef(bundle, sentence.audio_ref)}
                >
                  🔊
                </button>
                <GlossedSentence bundle={bundle} sentence={sentence} />
              </>
            ) : (
              sentence.en
            )}
          </p>
        </>
      )}

      <div className="mb-4 flex min-h-[52px] flex-wrap gap-2 border-b-2 border-gray-200 pb-2">
        {picked.map((wordIdx, pos) => (
          <button
            key={`${wordIdx}-${pos}`}
            disabled={disabled}
            className="rounded-xl border-2 border-b-4 border-gray-200 bg-white px-3 py-2 font-semibold"
            onClick={() => setPicked(picked.filter((_, p) => p !== pos))}
          >
            {exercise.wordBank[wordIdx]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {exercise.wordBank.map((word, i) => {
          const used = picked.includes(i);
          return (
            <button
              key={i}
              disabled={disabled || used}
              className={`rounded-xl border-2 border-b-4 border-gray-200 bg-white px-3 py-2 font-semibold ${
                used ? "opacity-30" : ""
              }`}
              onClick={() => setPicked([...picked, i])}
            >
              {word}
            </button>
          );
        })}
      </div>

      <CheckButton
        disabled={disabled || picked.length === 0}
        onClick={() => onGrade(grade(tokens, sentence, direction).correct)}
      />
    </div>
  );
}
