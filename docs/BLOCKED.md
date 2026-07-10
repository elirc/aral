# Blockers (agent-recorded, per spec §HOW TO USE #3)

- **B1 iOS platform (T15):** `npx cap add ios` requires macOS + Xcode; this build
  ran on Windows. The Android shell was generated and synced successfully
  (`npx cap add android && npx cap sync`). Run the iOS step on a Mac:
  `cd packages/app && npx cap add ios && npx cap sync`.
- **B2 Lighthouse PWA audit (T15):** no Chrome instance was reachable from the
  build environment. The PWA prerequisites are in place (webmanifest with icons,
  generated service worker precaching the app shell, wasm included, CacheFirst
  runtime caching for /bundles/*). Run the audit manually:
  `npm run build -w @aral/app && npx vite preview` → Chrome DevTools → Lighthouse.
- **B3 Browser-interactive acceptance checks (T8/T10/T16):** SQLite
  persistence across reload, full offline lesson play (devtools offline), and the
  no-unhandled-rejections manual pass need a real browser session. All
  code paths are in place and unit/integration-tested where possible
  (machine transitions, derived-state property, two-device convergence);
  the manual pass remains to be done by a human.
