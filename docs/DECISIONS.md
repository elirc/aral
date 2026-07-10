# Decisions (agent-recorded, per spec §HOW TO USE #1)

- **D1 `tzOffsetMin` sign convention:** positive = east of UTC (Manila = +480), i.e.
  `-Date.prototype.getTimezoneOffset()`. Local day number = `floor((utcMs + tzOffsetMin*60000) / 86400000)`.
- **D2 `computeXp` and "today":** the §8 signature takes only `events`, but "today"
  needs a clock and §13 forbids calling `Date.now()` inside shared logic. Resolved by
  optional trailing parameters: `computeXp(events, now?: Date, tzOffsetMin?: number)`
  (defaults supplied by callers in the app layer, never inside shared). An event's own
  `tzOffsetMin` decides which local day that event belongs to; the `now`/`tzOffsetMin`
  arguments decide what "today" is.
- **D3 Streak freezes are derived, not event-sourced:** `computeStreak` derives both
  earning (1 per 7 consecutive days, bank max 2) and consumption (gap days) purely from
  the completion-day pattern, so every device computes identical values. The
  `streak_freeze_earned` event still exists per §7 and is emitted by the client when it
  observes a new multiple-of-7 streak, but reducers do not depend on it (double emission
  across devices would corrupt a count-based derivation).
- **D4 Streak display after a gap:** if missed days since the last active day exceed
  banked freezes, `current` is reported as 0 (dead streak) until the next completion
  starts a new one.
- **D5 SRS state carries `reps`:** §9 defines state as `{interval, ease, due}`, but
  "most-overdue first, then new items" requires distinguishing a never-graded item
  (introduced due tomorrow) from an `again`-reset item. Added `reps: number` (count of
  grades applied). `selectDueItems` orders: graded items by overdue days desc, then new
  (reps=0) items, ties broken by item id lexicographic.
- **D6 `selectDueItems` timezone:** signature gains optional `tzOffsetMin` (default 0)
  to convert `now` to a local date for due comparison, consistent with D2.
- **D7 Node adapter for Hono:** `@hono/node-server` is not on the approved dependency
  list (§4.3), and Hono cannot listen on Node without an adapter. Rather than adding a
  dependency, `packages/server/src/node-adapter.ts` is a ~40-line hand-written
  IncomingMessage→Request / Response→ServerResponse bridge. Swap for @hono/node-server
  if the list is ever amended.
- **D8 Clock-future events:** §7 E5 says "server rejects (400)" but §10's
  `sync.push` output shape has per-event `rejected: {id, reason}[]`. Per-event rejection
  wins (reason `"clock_future"`); the call itself succeeds so valid events in the same
  batch are not lost.
- **D9 `grade()` hyphen handling:** `normalize()` keeps hyphens (per §8 comment); the
  hyphen/space equivalence required by the test table is applied inside `grade()` via a
  canonical form (hyphens → spaces) computed on both sides.
- **D10 Match-pairs grading:** each wrong pairing counts as one wrong answer (one
  heart), consistent with R3; the exercise itself always completes.
- **D11 Lesson flow:** exercises are presented once in order (no re-queue of misses);
  the spec defines mistakes only as heart loss. `perfect` = zero hearts lost in session.
- **D12 Bundle audio prefetch:** after bundle download the app fetches every audio file
  once so the Workbox CacheFirst runtime cache holds them for offline (R8). Failures are
  non-fatal (placeholder audio may be missing in dev).
- **D13 settings_changed events:** settings live in the client `kv` table for instant
  reads, and every change also appends a `settings_changed` event so other devices
  converge (last event in the deterministic (occurredAt, id) order wins).
- **D14 New-item introduction day:** items introduced by a `lesson_completed` event are
  due the day after that event's local day (spec: "due tomorrow").
- **D16 `@types/*` packages:** treated as part of the approved `typescript`
  toolchain (compile-time declaration shims, zero runtime code), not as new
  dependencies: `@types/node`, `@types/js-yaml`, `@types/react`,
  `@types/react-dom`. Strictly interpreting §4.3 to exclude them would make the
  approved `typescript` strict mode unusable with the approved runtime deps.
- **D17 Account switching wipes local data:** logging into a different account
  than the last one recorded on this device wipes the local DB first, so two
  users' event logs never merge into one stream.
- **D18 No @vitejs/plugin-react:** not on the approved list; Vite's esbuild
  transforms TSX natively (tsconfig `jsx: react-jsx`). Costs fast-refresh in dev
  (full page reload), nothing in production.
- **D19 Review XP:** unspecified by the spec; a completed review session grants
  10 XP via `review_completed.xp` (symmetric with lessons, no perfect bonus).
- **D20 Tailwind without autoprefixer:** autoprefixer isn't on the approved
  list; Tailwind v3 runs as the sole PostCSS plugin. Target browsers (evergreen +
  Capacitor webviews) don't need legacy prefixes.
- **D15 Sentence `alt` answers:** `Sentence` schema gains optional `alt: string[]`
  (default `[]`) per §8.4. `alt` entries apply to the direction whose target they match
  (compared canonically against the graded target text).
