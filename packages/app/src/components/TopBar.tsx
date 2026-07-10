import { Link } from "react-router-dom";
import { useApp } from "@/state/store";

export function TopBar() {
  const derived = useApp((s) => s.derived);
  const hearts = derived?.hearts.hearts ?? 5;
  const streak = derived?.streak.current ?? 0;
  const xp = derived?.xp.total ?? 0;

  return (
    <header className="sticky top-0 z-10 border-b-2 border-gray-200 bg-white">
      <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-2">
        <Link to="/" className="text-xl font-extrabold text-brand">
          Aral
        </Link>
        <div className="flex-1" />
        <span className="font-bold" title="streak">🔥 {streak}</span>
        <span className="font-bold text-amber-500" title="total XP">⚡ {xp}</span>
        <span className="font-bold text-red-500" title="hearts">❤️ {hearts}</span>
        <Link to="/profile" aria-label="profile" className="ml-1 text-xl">👤</Link>
      </div>
    </header>
  );
}
