import { useMemo, useRef, useState } from "react";
import type { Bundle, Exercise } from "@aral/shared";
import { playRef } from "@/lib/audio";
import { seededShuffle } from "./shuffle";

type Match = Extract<Exercise, { type: "match_pairs" }>;

/**
 * Match 5 Tagalog words to their English meanings. Completes when all pairs
 * match; ≥1 wrong pairing grades the whole exercise wrong (DECISIONS D10).
 */
export function MatchPairsEx({
  exercise,
  bundle,
  onGrade,
}: {
  exercise: Match;
  bundle: Bundle;
  onGrade: (correct: boolean) => void;
}) {
  const vocab = exercise.pairs
    .map((p) => bundle.vocab[p.vocabId])
    .filter((v): v is NonNullable<typeof v> => v !== undefined);
  const lefts = useMemo(() => seededShuffle(vocab.map((v) => v.id), exercise.id + "L"), [exercise]);
  const rights = useMemo(() => seededShuffle(vocab.map((v) => v.id), exercise.id + "R"), [exercise]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [flash, setFlash] = useState<string | null>(null);
  const mistakes = useRef(0);
  const byId = Object.fromEntries(vocab.map((v) => [v.id, v]));

  const tryMatch = (rightId: string) => {
    if (!selectedLeft) return;
    if (selectedLeft === rightId) {
      playRef(bundle, byId[rightId]?.audio_ref);
      const next = new Set(matched).add(rightId);
      setMatched(next);
      setSelectedLeft(null);
      if (next.size === vocab.length) onGrade(mistakes.current === 0);
    } else {
      mistakes.current += 1;
      setFlash(rightId);
      setTimeout(() => setFlash(null), 400);
      setSelectedLeft(null);
    }
  };

  return (
    <div>
      <p className="mb-4 text-xl font-bold">Match the pairs</p>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-2">
          {lefts.map((id) => (
            <button
              key={id}
              disabled={matched.has(id)}
              className={`rounded-xl border-2 border-b-4 px-3 py-2 font-semibold ${
                matched.has(id)
                  ? "border-gray-100 opacity-30"
                  : selectedLeft === id
                    ? "border-sky-400 bg-sky-50"
                    : "border-gray-200 bg-white"
              }`}
              onClick={() => setSelectedLeft(selectedLeft === id ? null : id)}
            >
              {byId[id]?.tl}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          {rights.map((id) => (
            <button
              key={id}
              disabled={matched.has(id) || !selectedLeft}
              className={`rounded-xl border-2 border-b-4 px-3 py-2 font-semibold ${
                matched.has(id)
                  ? "border-gray-100 opacity-30"
                  : flash === id
                    ? "border-red-400 bg-red-50"
                    : "border-gray-200 bg-white"
              }`}
              onClick={() => tryMatch(id)}
            >
              {byId[id]?.en}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
