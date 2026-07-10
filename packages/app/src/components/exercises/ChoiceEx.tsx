import { useMemo, useState } from "react";
import type { Bundle, Exercise } from "@aral/shared";
import { GlossedSentence } from "../GlossedSentence";
import { seededShuffle } from "./shuffle";

type Choice = Extract<Exercise, { type: "choice" }>;

export function ChoiceEx({
  exercise,
  bundle,
  onGrade,
  disabled,
}: {
  exercise: Choice;
  bundle: Bundle;
  onGrade: (correct: boolean) => void;
  disabled: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const options = useMemo(
    () => seededShuffle([exercise.correct, ...exercise.distractors], exercise.id),
    [exercise],
  );
  const sentence = exercise.sentenceId ? bundle.sentences[exercise.sentenceId] : undefined;

  return (
    <div>
      <p className="mb-4 text-xl font-bold">{exercise.prompt}</p>
      {sentence && (
        <p className="mb-4 text-lg">
          <GlossedSentence bundle={bundle} sentence={sentence} />
        </p>
      )}
      <div className="flex flex-col gap-2">
        {options.map((opt) => (
          <button
            key={opt}
            disabled={disabled}
            className={`rounded-xl border-2 border-b-4 px-4 py-3 text-left font-semibold ${
              selected === opt ? "border-sky-400 bg-sky-50" : "border-gray-200 bg-white"
            }`}
            onClick={() => setSelected(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
      <CheckButton disabled={disabled || selected === null} onClick={() => onGrade(selected === exercise.correct)} />
    </div>
  );
}

export function CheckButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button
      disabled={disabled}
      className="mt-4 w-full rounded-xl bg-brand py-3 font-bold text-white disabled:bg-gray-200 disabled:text-gray-400"
      onClick={onClick}
    >
      Check
    </button>
  );
}
