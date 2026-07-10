import { Link } from "react-router-dom";
import { TopBar } from "@/components/TopBar";
import { useApp } from "@/state/store";

export default function ProfileScreen() {
  const derived = useApp((s) => s.derived);
  const loggedIn = useApp((s) => s.loggedIn);
  if (!derived) return null;

  const { xp, streak, hearts } = derived;
  const nextRegen = hearts.nextRegenAt
    ? new Date(hearts.nextRegenAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="min-h-screen bg-gray-50">
      <TopBar />
      <main className="mx-auto max-w-md p-4">
        <h1 className="mb-4 text-2xl font-extrabold">Your progress</h1>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Total XP" value={`⚡ ${xp.total}`} />
          <Stat label="XP today" value={`${xp.today}`} />
          <Stat label="Streak" value={`🔥 ${streak.current}`} sub={streak.todayDone ? "done today" : "not yet today"} />
          <Stat label="Streak freezes" value={`🧊 ${streak.freezes}`} sub="earn 1 per 7 days" />
          <Stat
            label="Hearts"
            value={`❤️ ${hearts.hearts}/5`}
            sub={nextRegen ? `next at ${nextRegen}` : "full"}
          />
          <Stat label="Lessons done" value={`${derived.completedLessonIds.length}`} />
        </div>
        {!loggedIn && (
          <Link to="/auth" className="mt-6 block rounded-xl bg-brand py-3 text-center font-bold text-white">
            Sign in to back up progress
          </Link>
        )}
        <Link to="/" className="mt-4 block text-center text-gray-500">Back to path</Link>
      </main>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border-2 border-gray-200 bg-white p-4">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="text-xl font-extrabold">{value}</p>
      {sub && <p className="text-xs text-gray-400">{sub}</p>}
    </div>
  );
}
