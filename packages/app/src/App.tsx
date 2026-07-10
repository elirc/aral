import { useEffect, useState } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { loadOrDownloadBundle } from "./content/bundle";
import { initDb } from "./db/sqlite";
import { startSyncWorker } from "./db/sync/outbox";
import AuthScreen from "./screens/Auth";
import LessonScreen from "./screens/Lesson";
import PathScreen from "./screens/Path";
import ProfileScreen from "./screens/Profile";
import ReviewScreen from "./screens/Review";
import SettingsScreen from "./screens/Settings";
import { hydrateStore, useApp } from "./state/store";

/**
 * HashRouter so the same build works as a file:// Capacitor webview and a
 * PWA without server-side rewrites.
 */
export default function App() {
  const ready = useApp((s) => s.ready);
  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        await initDb();
        await hydrateStore();
        await loadOrDownloadBundle();
        startSyncWorker();
      } catch (err) {
        console.error(err);
        setBootError(err instanceof Error ? err.message : String(err));
      }
    })();
  }, []);

  if (bootError) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <h1 className="mb-2 text-xl font-bold text-red-600">Something went wrong starting Aral</h1>
        <p className="mb-4 break-words text-sm text-gray-600">{bootError}</p>
        <button
          className="rounded-xl bg-brand px-6 py-3 font-bold text-white"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </div>
    );
  }

  if (!ready) {
    return <div className="p-8 text-center text-gray-400">Loading…</div>;
  }

  return (
    <ErrorBoundary>
      <HashRouter>
        <Routes>
          <Route path="/" element={<PathScreen />} />
          <Route path="/lesson/:lessonId" element={<LessonScreen />} />
          <Route path="/review" element={<ReviewScreen />} />
          <Route path="/profile" element={<ProfileScreen />} />
          <Route path="/settings" element={<SettingsScreen />} />
          <Route path="/auth" element={<AuthScreen />} />
        </Routes>
      </HashRouter>
    </ErrorBoundary>
  );
}
