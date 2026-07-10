import { Link } from "react-router-dom";
import { selectDueItems } from "@aral/shared";
import { TopBar } from "@/components/TopBar";
import { loadOrDownloadBundle } from "@/content/bundle";
import { currentTzOffsetMin } from "@/lib/device";
import { useApp } from "@/state/store";

/** Course path (R2): units → lessons; a lesson unlocks when the previous one has ≥1 completion. */
export default function PathScreen() {
  const bundle = useApp((s) => s.bundle);
  const derived = useApp((s) => s.derived);
  const loggedIn = useApp((s) => s.loggedIn);
  const completed = new Set(derived?.completedLessonIds ?? []);
  const dueCount = derived
    ? selectDueItems(derived.srs, new Date(), 20, currentTzOffsetMin()).length
    : 0;

  if (!bundle) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <h1 className="mb-2 text-xl font-bold">Welcome to Aral</h1>
        <p className="mb-4 text-gray-600">
          The course needs a one-time download. Connect to the internet and try again.
        </p>
        <button
          className="rounded-xl bg-brand px-6 py-3 font-bold text-white"
          onClick={() => void loadOrDownloadBundle()}
        >
          Download course
        </button>
      </div>
    );
  }

  // flatten course order to compute unlock states
  const orderedLessons = bundle.units
    .flatMap((u) => u.lessons.map((l) => ({ unit: u, lesson: l })))
    .sort((a, b) => a.unit.order - b.unit.order || a.lesson.order - b.lesson.order);
  const unlocked = new Set<string>();
  let previousDone = true;
  for (const { lesson } of orderedLessons) {
    if (previousDone) unlocked.add(lesson.id);
    previousDone = completed.has(lesson.id);
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <TopBar />
      <main className="mx-auto max-w-md p-4">
        {!loggedIn && (
          <p className="mb-3 text-sm text-gray-500">
            Playing locally —{" "}
            <Link to="/auth" className="font-semibold text-sky-600">
              sign in
            </Link>{" "}
            to back up and sync progress.
          </p>
        )}

        <Link
          to="/review"
          className="mb-4 flex items-center justify-between rounded-2xl border-2 border-gray-200 bg-white p-4"
        >
          <div>
            <p className="font-extrabold">Review</p>
            <p className="text-sm text-gray-500">
              {dueCount > 0 ? `${dueCount} item(s) due — refills your hearts` : "Nothing due yet"}
            </p>
          </div>
          <span className="text-2xl">🔁</span>
        </Link>

        {bundle.units.map((unit) => (
          <section key={unit.id} className="mb-4 rounded-2xl border-2 border-gray-200 bg-white p-4">
            <h2 className="mb-2 text-lg font-extrabold">
              Unit {unit.order}: {unit.title}
            </h2>
            {unit.lessons.map((lesson) => {
              const isDone = completed.has(lesson.id);
              const isUnlocked = unlocked.has(lesson.id);
              return (
                <div
                  key={lesson.id}
                  className="flex items-center gap-3 border-t border-gray-100 py-2"
                >
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-full font-bold text-white ${
                      isDone ? "bg-amber-400" : isUnlocked ? "bg-brand" : "bg-gray-300"
                    }`}
                  >
                    {isDone ? "★" : isUnlocked ? "▶" : "🔒"}
                  </span>
                  <span className="flex-1 font-semibold">{lesson.title}</span>
                  {isUnlocked && (
                    <Link
                      to={`/lesson/${lesson.id}`}
                      className="rounded-xl bg-brand px-4 py-2 font-bold text-white"
                    >
                      {isDone ? "Redo" : "Start"}
                    </Link>
                  )}
                </div>
              );
            })}
          </section>
        ))}

        <div className="flex justify-center gap-4 pb-8 text-sm text-gray-500">
          <Link to="/settings">Settings</Link>
          <Link to="/profile">Profile</Link>
        </div>
      </main>
    </div>
  );
}
