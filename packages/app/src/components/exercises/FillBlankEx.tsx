import { useState } from "react";
import { normalize, type Bundle, type Exercise } from "@aral/shared";
import { playRef } from "@/lib/audio";
import { CheckButton } from "./ChoiceEx";

type FillBlank = Extract<Exercise, { type: "fill_blank" }>;

export function FillBlankEx({
  exercise,
  bundle,
  onGrade,
  disabled,
}: {
  exercise: FillBlank;
  bundle: Bundle;
  onGrade: (correct: boolean) => void;
  disabled: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const sentence = bundle.sentences[exercise.sentenceId];
  if (!sentence) return <p className="text-red-500">Missing sentence {exercise.sentenceId}</p>;

  const words = sentence.tl.split(/\s+/);
  const answer = words[exercise.blankIndex] ?? "";

  return (
    <div>
      <p className="mb-1 text-xl font-bold">Fill in the blank</p>
      <p className="mb-1 text-sm text-gray-500">“{sentence.en}”</p>
      <p className="mb-4 text-lg font-semibold">
        <button
          className="mr-2 min-h-0 rounded-lg bg-sky-500 px-2 py-1 text-white"
          aria-label="play sentence audio"
          onClick={() => playRef(bundle, sentence.audio_ref)}
        >
          🔊
        </button>
        {words.map((w, i) =>
          i === exercise.blankIndex ? (
            <span key={i} className="mx-1 inline-block min-w-[70px] border-b-2 border-sky-400 text-center text-sky-600">
              {selected ?? " "}
            </span>
          ) : (
            <span key={i}> {w}</span>
          ),
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {exercise.options.map((opt) => (
          <button
            key={opt}
            disabled={disabled}
            className={`rounded-xl border-2 border-b-4 px-4 py-2 font-semibold ${
              selected === opt ? "border-sky-400 bg-sky-50" : "border-gray-200 bg-white"
            }`}
            onClick={() => setSelected(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
      <CheckButton
        disabled={disabled || selected === null}
        onClick={() => onGrade(normalize(selected!) === normalize(answer))}
      />
    </div>
  );
}
