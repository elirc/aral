import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { selectDueItems, type ReviewGrade } from "@aral/shared";
import { GlossedSentence } from "@/components/GlossedSentence";
import { playRef } from "@/lib/audio";
import { currentTzOffsetMin } from "@/lib/device";
import { record } from "@/lib/record";
import { useSetting } from "@/lib/settings";
import { useApp } from "@/state/store";

const REVIEW_XP = 10;

/** SRS review session (R6): up to 20 due items; completing refills hearts (R4). */
export default function ReviewScreen() {
  const bundle = useApp((s) => s.bundle);
  const derived = useApp((s) => s.derived);
  const showStress = useSetting("stress_marks", "on") === "on";
  // freeze the queue at mount so grading doesn't reshuffle it mid-session
  const queue = useMemo(
    () => (derived ? selectDueItems(derived.srs, new Date(), 20, currentTzOffsetMin()) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(false);
  const completionSent = useRef(false);

  if (!bundle || !derived) return null;

  if (queue.length === 0 && !done) {
    return (
      <Center>
        <p className="mb-2 text-5xl">🌤️</p>
        <h1 className="mb-3 text-xl font-extrabold">Nothing due right now</h1>
        <p className="mb-4 text-gray-600">Finish a lesson to plant new words, then come back tomorrow.</p>
        <Link to="/" className="block rounded-xl bg-brand py-3 font-bold text-white">Back to path</Link>
      </Center>
    );
  }

  if (done) {
    return (
      <Center>
        <p className="mb-2 text-5xl">💚</p>
        <h1 className="mb-3 text-xl font-extrabold">Review complete!</h1>
        <p className="mb-4 text-gray-600">+{REVIEW_XP} XP · Hearts refilled to full.</p>
        <Link to="/" className="block rounded-xl bg-brand py-3 font-bold text-white">Continue</Link>
      </Center>
    );
  }

  const key = queue[index]!;
  const [itemType, itemId] = key.split(":") as ["vocab" | "sentence", string];
  const vocab = itemType === "vocab" ? bundle.vocab[itemId] : undefined;
  const sentence = itemType === "sentence" ? bundle.sentences[itemId] : undefined;

  const gradeItem = async (grade: ReviewGrade) => {
    await record.reviewGraded(itemType, itemId, grade);
    setRevealed(false);
    if (index + 1 >= queue.length) {
      if (!completionSent.current) {
        completionSent.current = true;
        await record.reviewCompleted(queue.length, REVIEW_XP);
        await record.heartsRefilled("review"); // R4: full refill
      }
      setDone(true);
    } else {
      setIndex(index + 1);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto flex max-w-md items-center gap-3 p-4">
        <Link to="/" aria-label="quit review" className="text-xl text-gray-400">✕</Link>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-gray-200">
          <div className="h-full rounded-full bg-brand" style={{ width: `${(index / queue.length) * 100}%` }} />
        </div>
        <span className="text-sm font-bold text-gray-500">{index + 1}/{queue.length}</span>
      </div>

      <main className="mx-auto max-w-md p-4">
        <div className="rounded-2xl border-2 border-gray-200 bg-white p-6 text-center">
          {vocab && (
            <>
              <p className="mb-2 text-3xl font-extrabold">{showStress ? vocab.stress_tl : vocab.tl}</p>
              <button
                className="mb-4 rounded-xl bg-sky-500 px-4 py-2 text-white"
                onClick={() => playRef(bundle, vocab.audio_ref)}
              >
                🔊
              </button>
              {revealed && (
                <div className="mb-2 border-t border-gray-100 pt-3">
                  <p className="text-lg font-semibold">{vocab.en}</p>
                  <p className="text-sm text-gray-400">root: {vocab.root} · {vocab.pos}</p>
                </div>
              )}
            </>
          )}
          {sentence && (
            <>
              <p className="mb-2 text-xl font-bold">
                <GlossedSentence bundle={bundle} sentence={sentence} />
              </p>
              <button
                className="mb-4 rounded-xl bg-sky-500 px-4 py-2 text-white"
                onClick={() => playRef(bundle, sentence.audio_ref)}
              >
                🔊
              </button>
              {revealed && (
                <p className="mb-2 border-t border-gray-100 pt-3 text-lg">{sentence.en}</p>
              )}
            </>
          )}

          {!revealed ? (
            <button
              className="w-full rounded-xl bg-brand py-3 font-bold text-white"
              onClick={() => setRevealed(true)}
            >
              Show answer
            </button>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              <GradeBtn label="Again" color="bg-red-500" onClick={() => void gradeItem("again")} />
              <GradeBtn label="Hard" color="bg-amber-500" onClick={() => void gradeItem("hard")} />
              <GradeBtn label="Good" color="bg-brand" onClick={() => void gradeItem("good")} />
              <GradeBtn label="Easy" color="bg-sky-500" onClick={() => void gradeItem("easy")} />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function GradeBtn({ label, color, onClick }: { label: string; color: string; onClick: () => void }) {
  return (
    <button className={`rounded-xl py-3 text-sm font-bold text-white ${color}`} onClick={onClick}>
      {label}
    </button>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md p-6">
      <div className="rounded-2xl border-2 border-gray-200 bg-white p-6 text-center">{children}</div>
    </div>
  );
}
