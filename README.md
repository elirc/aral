# Aral v3 — local-first Tagalog learning app

Built to `docs/` + the v3 spec: **one React PWA codebase** (Vite + Capacitor for
iOS/Android), client-side SQLite as the source of truth, an append-only progress
event log synced to a thin Hono + tRPC + libsql server that derives nothing.

```
packages/shared   zod schemas (events §7, content §6), gamification §8,
                  grading §8.4, SM-2-lite SRS §9, derived-state rebuild — pure, tested
packages/server   Hono + tRPC v11 + Drizzle/libsql: auth, sync.push/pull, manifest,
                  static /bundles (≈400 lines)
packages/app      React PWA: SQLite (capacitor sqlite / jeep-sqlite web), zustand,
                  lesson state machine, 5 exercise types, tap-gloss, SRS review,
                  sync worker, Tailwind UI; wrapped by Capacitor
content/          YAML course sources + compiler with hard lints → dist/bundle-v{N}.json
docs/             DECISIONS.md (agent choices) · BLOCKED.md (environment blockers)
```

## Run it

```sh
npm install
npm run build:content     # YAML -> content/dist (bundle + placeholder audio)
npm run dev:server        # Hono on :8787 (libsql file db in packages/server/data)
npm run dev:app           # Vite on :5173 (proxies /trpc + /bundles to :8787)
```

Open http://localhost:5173 — works as a guest immediately; register to sync.

```sh
npm test                  # all workspaces: shared (61) + content (13) + server (8) + app (12)
npm run typecheck         # strict TS everywhere
```

### Mobile shells

```sh
npm run build -w @aral/app
cd packages/app && npx cap sync        # android/ generated; ios needs macOS (BLOCKED.md B1)
```

## How sync works (the short version)

Every action is an immutable event with a client UUID (§7). The client appends
to SQLite, re-derives XP/streak/hearts/SRS locally (`rebuildDerivedState`), and a
background worker pushes unsynced events / pulls a server cursor (push-then-pull,
backoff 1s/4s/16s). The server stores events with `ON CONFLICT DO NOTHING` and
serves them back in insertion order; reducers order by `(occurredAt, id)` so every
device converges — proven by the two-device convergence test
(`packages/server/test/convergence.test.ts`).

## Verified in this build

- 94 tests across 4 workspaces, all green; strict typecheck clean
- SRS worked example from §9 encoded exactly; 90-day reduce <50ms
- Server: refresh rotation, dedup on duplicate push, clock-future rejection (E5)
- Content build fails listing every lint violation (each case tested)
- Vite + PWA build (service worker, manifest, icons, wasm) and Android `cap sync`

See `docs/BLOCKED.md` for the three environment-bound checks that need a human
with a browser / a Mac.

## Source-based improvement course

[Start the course](astraupskill/README.md). Follow event identity, queued persistence reconciliation, and clock-correction regression tests.
