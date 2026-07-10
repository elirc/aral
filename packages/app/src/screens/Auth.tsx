import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { kvGet, kvSet } from "@/db/dao/kv";
import { wipeDb } from "@/db/sqlite";
import { syncNow } from "@/db/sync/outbox";
import { trpc } from "@/lib/trpc";
import { hydrateStore, useApp } from "@/state/store";

/**
 * R1: email+password auth. Guest progress is adopted on sign-up: the local
 * events simply sync. Logging into a DIFFERENT account than last time wipes
 * local data first so two users' logs never merge (DECISIONS D17).
 */
export default function AuthScreen() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const lastEmail = await kvGet<string>("account_email");
      if (mode === "login" && lastEmail && lastEmail !== email.toLowerCase()) {
        await wipeDb(); // switching accounts: never merge two users' event logs
        await hydrateStore();
      }
      const tokens =
        mode === "register"
          ? await trpc.auth.register.mutate({ email, password })
          : await trpc.auth.login.mutate({ email, password });
      await kvSet("auth_tokens", tokens);
      await kvSet("account_email", email.toLowerCase());
      useApp.getState().setLoggedIn(true);
      void syncNow(); // pushes guest events, pulls other-device events
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md p-6">
      <div className="rounded-2xl border-2 border-gray-200 bg-white p-6">
        <h1 className="mb-1 text-center text-2xl font-extrabold">
          {mode === "register" ? "Create your account" : "Welcome back"}
        </h1>
        <p className="mb-4 text-center text-sm text-gray-500">
          {mode === "register"
            ? "Your local progress carries over automatically."
            : "Sync your progress across devices."}
        </p>
        <form className="flex flex-col gap-3" onSubmit={submit}>
          <input
            type="email"
            required
            placeholder="Email"
            className="rounded-xl border-2 border-gray-200 p-3"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Password (8+ characters)"
            className="rounded-xl border-2 border-gray-200 p-3"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className="rounded-xl bg-brand py-3 font-bold text-white disabled:opacity-50">
            {busy ? "…" : mode === "register" ? "Sign up" : "Log in"}
          </button>
        </form>
        <button
          className="mt-3 w-full py-2 text-sm text-sky-600"
          onClick={() => setMode(mode === "register" ? "login" : "register")}
        >
          {mode === "register" ? "Already have an account? Log in" : "New here? Create an account"}
        </button>
        <Link to="/" className="block py-2 text-center text-sm text-gray-500">
          Continue as guest
        </Link>
      </div>
    </div>
  );
}
