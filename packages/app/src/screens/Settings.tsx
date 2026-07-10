import { useNavigate } from "react-router-dom";
import { TopBar } from "@/components/TopBar";
import { kvGet, kvSet } from "@/db/dao/kv";
import { wipeDb } from "@/db/sqlite";
import { record } from "@/lib/record";
import { useSetting } from "@/lib/settings";
import { trpc, type AuthTokens } from "@/lib/trpc";
import { useApp } from "@/state/store";

/** R10: stress toggle, autoplay toggle, sign out, delete local data. */
export default function SettingsScreen() {
  const navigate = useNavigate();
  const loggedIn = useApp((s) => s.loggedIn);
  const stress = useSetting("stress_marks", "on");
  const autoplay = useSetting("audio_autoplay", "on");

  const signOut = async () => {
    const tokens = await kvGet<AuthTokens>("auth_tokens");
    if (tokens) await trpc.auth.logout.mutate({ refreshToken: tokens.refreshToken }).catch(() => {});
    await kvSet("auth_tokens", null);
    useApp.getState().setLoggedIn(false);
    navigate("/");
  };

  const deleteLocal = async () => {
    if (!window.confirm("Delete ALL local data (progress, settings, downloaded course)?")) return;
    await wipeDb();
    window.location.reload();
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <TopBar />
      <main className="mx-auto max-w-md p-4">
        <h1 className="mb-4 text-2xl font-extrabold">Settings</h1>

        <Toggle
          label="Show stress marks"
          sub="Display accents like kumustá in glosses and reviews"
          value={stress === "on"}
          onChange={(v) => void record.settingsChanged("stress_marks", v ? "on" : "off")}
        />
        <Toggle
          label="Audio autoplay"
          sub="Play sentence audio automatically after a correct answer"
          value={autoplay === "on"}
          onChange={(v) => void record.settingsChanged("audio_autoplay", v ? "on" : "off")}
        />

        <div className="mt-6 flex flex-col gap-3">
          {loggedIn && (
            <button className="rounded-xl border-2 border-gray-300 py-3 font-bold text-gray-600" onClick={() => void signOut()}>
              Sign out
            </button>
          )}
          <button className="rounded-xl border-2 border-red-300 py-3 font-bold text-red-600" onClick={() => void deleteLocal()}>
            Delete local data
          </button>
        </div>
        <button className="mt-4 w-full py-2 text-gray-500" onClick={() => navigate("/")}>
          Back to path
        </button>
      </main>
    </div>
  );
}

function Toggle({
  label,
  sub,
  value,
  onChange,
}: {
  label: string;
  sub: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      className="mb-3 flex w-full items-center justify-between rounded-2xl border-2 border-gray-200 bg-white p-4 text-left"
      onClick={() => onChange(!value)}
      role="switch"
      aria-checked={value}
    >
      <span>
        <span className="block font-bold">{label}</span>
        <span className="block text-sm text-gray-500">{sub}</span>
      </span>
      <span
        className={`ml-3 inline-block h-7 w-12 shrink-0 rounded-full p-1 transition-colors ${value ? "bg-brand" : "bg-gray-300"}`}
      >
        <span
          className={`block h-5 w-5 rounded-full bg-white transition-transform ${value ? "translate-x-5" : ""}`}
        />
      </span>
    </button>
  );
}
