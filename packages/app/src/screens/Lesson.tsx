import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { Exercise } from "@aral/shared";
import { ChoiceEx } from "@/components/exercises/ChoiceEx";
import { FillBlankEx } from "@/components/exercises/FillBlankEx";
import { MatchPairsEx } from "@/components/exercises/MatchPairsEx";
import { TapsEx } from "@/components/exercises/TapsEx";
import { initialMachine, isPerfect, transition, type Machine } from "@/engine/lessonMachine";
import { preloadRef, playRef } from "@/lib/audio";
import { record } from "@/lib/record";
import { useApp } from "@/state/store";

const LESSON_XP = 10;
const PERFECT_BONUS = 5;

export default function LessonScreen() {
  const { lessonId } = useParams<{ lessonId: string }>();
  const navigate = useNavigate();
  const bundle = useApp((s) => s.bundle);
  const derived = useApp((s) => s.derived);
  const [machine, setMachine] = useState<Machine>(initialMachine);
  const [showTip, setShowTip] = useState(true);
  const completionSent = useRef(false);
  const streakBefore = useRef(0);

  const lesson = bundle?.units.flatMap((u) => u.lessons).find((l) => l.id === lessonId);
  const hearts = derived?.hearts.hearts ?? 0;

  // start the machine once bundle + lesson are known
  useEffect(() => {
    if (!lesson || machine.state.tag !== "idle") return;
    streakBefore.current = derived?.streak.current ?? 0;
    setMachine((m) =>
      transition(m, { type: "START", totalExercises: lesson.exerciseIds.length, hearts }),
    );
  }, [lesson, machine.state.tag, hearts, derived]);

  // record the completion event exactly once (spec §7: events are the truth)
  useEffect(() => {
    if (machine.state.tag !== "summary" || !machine.state.completed || completionSent.current)
      return;
    completionSent.current = true;
    const perfect = isPerfect(machine);
    void (async () => {
      await record.lessonCompleted(lessonId!, perfect, LESSON_XP + (perfect ? PERFECT_BONUS : 0));
      // audit-only freeze event when a 7-day milestone is crossed (DECISIONS D3)
      const after = useApp.getState().derived?.streak.current ?? 0;
      if (after > streakBefore.current && after > 0 && after % 7 === 0) {
        await record.streakFreezeEarned();
      }
    })();
  }, [machine, lessonId]);

  if (!bundle || !lesson) {
    return (
      <div className="p-6 text-center">
        <p className="mb-4">Lesson not found.</p>
        <Link to="/" className="font-bold text-sky-600">Back to path</Link>
      </div>
    );
  }

  const { state, ctx } = machine;

  if (hearts <= 0 && state.tag === "presenting" && ctx.mistakes === 0) {
    return (
      <CenterCard emoji="💔" title="You're out of hearts">
        <p className="mb-4 text-gray-600">Do a Review session to refill, or wait for hearts to regenerate.</p>
        <Link to="/review" className="mb-2 block rounded-xl bg-brand py-3 font-bold text-white">Review to refill</Link>
        <Link to="/" className="block py-2 text-gray-500">Back to path</Link>
      </CenterCard>
    );
  }

  if (state.tag === "summary") {
    if (state.endedByHearts) {
      return (
        <CenterCard emoji="💔" title="Out of hearts!">
          <p className="mb-4 text-gray-600">Practice makes perfect — do a Review session to refill your hearts.</p>
          <Link to="/review" className="mb-2 block rounded-xl bg-brand py-3 font-bold text-white">Review to refill</Link>
          <Link to="/" className="block py-2 text-gray-500">Back to path</Link>
        </CenterCard>
      );
    }
    if (state.completed) {
      const perfect = isPerfect(machine);
      return (
        <CenterCard emoji={perfect ? "🏆" : "🎉"} title={perfect ? "Perfect lesson!" : "Lesson complete!"}>
          <p className="mb-4 text-gray-600">
            +{LESSON_XP + (perfect ? PERFECT_BONUS : 0)} XP{perfect ? " (perfect bonus!)" : ""}
          </p>
          <Link to="/" className="block rounded-xl bg-brand py-3 font-bold text-white">Continue</Link>
        </CenterCard>
      );
    }
    return (
      <CenterCard emoji="👋" title="Lesson ended">
        <Link to="/" className="block rounded-xl bg-brand py-3 font-bold text-white">Back to path</Link>
      </CenterCard>
    );
  }

  if (lesson.tip && showTip && state.tag === "presenting" && state.index === 0 && ctx.mistakes === 0) {
    return (
      <CenterCard emoji="💡" title={lesson.tip.title}>
        <p className="mb-4 whitespace-pre-line text-left text-gray-700">{lesson.tip.body_md}</p>
        <button className="w-full rounded-xl bg-brand py-3 font-bold text-white" onClick={() => setShowTip(false)}>
          Got it
        </button>
      </CenterCard>
    );
  }

  const index = state.tag === "presenting" || state.tag === "grading" || state.tag === "feedback" ? state.index : 0;
  const exercise = bundle.exercises[lesson.exerciseIds[index] ?? ""];
  if (!exercise) return null;

  const onGrade = (correct: boolean) => {
    let m = transition(machine, { type: "SUBMIT" });
    m = transition(m, { type: "GRADED", correct });
    setMachine(m);
    if (!correct) void record.heartLost();
    // C4: preload next exercise's audio during feedback
    const nextEx = bundle.exercises[lesson.exerciseIds[index + 1] ?? ""];
    if (nextEx && "sentenceId" in nextEx && nextEx.sentenceId) {
      preloadRef(bundle, bundle.sentences[nextEx.sentenceId]?.audio_ref);
    }
    const autoplay = (useApp.getState().derived?.settings["audio_autoplay"] ?? "on") === "on";
    if (autoplay && correct && "sentenceId" in exercise && exercise.sentenceId) {
      playRef(bundle, bundle.sentences[exercise.sentenceId]?.audio_ref);
    }
  };

  const progress = (index / lesson.exerciseIds.length) * 100;
  const disabled = state.tag === "feedback" || state.tag === "grading";

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto flex max-w-md items-center gap-3 p-4">
        <button aria-label="quit lesson" className="min-h-0 text-xl text-gray-400" onClick={() => navigate("/")}>
          ✕
        </button>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-gray-200">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${progress}%` }} />
        </div>
        <span className="font-bold text-red-500">❤️ {ctx.heartsRemaining}</span>
      </div>

      <main className="mx-auto max-w-md p-4 pb-32">
        <div className="rounded-2xl border-2 border-gray-200 bg-white p-4">
          <ExerciseView key={`${exercise.id}`} exercise={exercise} onGrade={onGrade} disabled={disabled} />
        </div>
      </main>

      {state.tag === "feedback" && (
        <div className={`fixed inset-x-0 bottom-0 ${state.correct ? "bg-green-100" : "bg-red-100"}`}>
          <div className="mx-auto max-w-md p-4">
            <p className="mb-1 font-extrabold">{state.correct ? "Nice!" : "Not quite."}</p>
            {!state.correct && "mistakeNote" in exercise && exercise.mistakeNote && (
              <p className="mb-2 text-sm text-gray-700">{exercise.mistakeNote}</p>
            )}
            {!state.correct && "sentenceId" in exercise && exercise.sentenceId && (
              <p className="mb-2 text-sm text-gray-700">
                Answer: <b>{bundle.sentences[exercise.sentenceId]?.tl}</b> —{" "}
                {bundle.sentences[exercise.sentenceId]?.en}
              </p>
            )}
            <button
              className="w-full rounded-xl bg-brand py-3 font-bold text-white"
              onClick={() => setMachine(transition(machine, { type: "CONTINUE" }))}
            >
              Continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ExerciseView({
  exercise,
  onGrade,
  disabled,
}: {
  exercise: Exercise;
  onGrade: (correct: boolean) => void;
  disabled: boolean;
}) {
  const bundle = useApp((s) => s.bundle)!;
  switch (exercise.type) {
    case "choice":
      return <ChoiceEx exercise={exercise} bundle={bundle} onGrade={onGrade} disabled={disabled} />;
    case "translate_taps":
    case "listen_taps":
      return <TapsEx exercise={exercise} bundle={bundle} onGrade={onGrade} disabled={disabled} />;
    case "match_pairs":
      return <MatchPairsEx exercise={exercise} bundle={bundle} onGrade={onGrade} />;
    case "fill_blank":
      return <FillBlankEx exercise={exercise} bundle={bundle} onGrade={onGrade} disabled={disabled} />;
  }
}

function CenterCard({ emoji, title, children }: { emoji: string; title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md p-6">
      <div className="rounded-2xl border-2 border-gray-200 bg-white p-6 text-center">
        <p className="mb-2 text-5xl">{emoji}</p>
        <h1 className="mb-3 text-xl font-extrabold">{title}</h1>
        {children}
      </div>
    </div>
  );
}
