import { ProgressEvent } from "@aral/shared";
import * as eventsDao from "@/db/dao/events";
import { kvGet, kvSet } from "@/db/dao/kv";
import { newUuid, isoWithOffset, currentTzOffsetMin } from "@/lib/device";
import { trpc, type AuthTokens } from "@/lib/trpc";
import { useApp } from "@/state/store";

/**
 * Sync worker (spec C3): push then pull, in the background, never blocking
 * UI. Triggers: app start, window "online", every 5 minutes foregrounded,
 * and after each recorded batch. Exponential backoff 1s/4s/16s then give up
 * until the next trigger.
 */

let running = false;

async function refreshAuthIfNeeded(): Promise<boolean> {
  const tokens = await kvGet<AuthTokens>("auth_tokens");
  if (!tokens) return false;
  try {
    const fresh = await trpc.auth.refresh.mutate({ refreshToken: tokens.refreshToken });
    await kvSet("auth_tokens", fresh);
    return true;
  } catch {
    return false;
  }
}

async function pushOnce(): Promise<void> {
  const unsynced = await eventsDao.listUnsynced();
  if (unsynced.length === 0) return;
  for (let i = 0; i < unsynced.length; i += 500) {
    const batch = unsynced.slice(i, i + 500);
    const res = await trpc.sync.push.mutate({ events: batch });
    await eventsDao.markSynced(res.accepted);
    // E5: clamp clock-future events to (client) present, regenerate id, retry next cycle
    for (const rej of res.rejected) {
      if (rej.reason !== "clock_future") continue;
      const original = batch.find((e) => e.id === rej.id);
      if (!original) continue;
      console.warn(`sync: clamping clock-future event ${rej.id}`);
      const now = new Date();
      const replacement = ProgressEvent.parse({
        ...original,
        id: newUuid(),
        occurredAt: isoWithOffset(now),
        tzOffsetMin: currentTzOffsetMin(now),
      });
      await useApp.getState().replaceEvent(rej.id, replacement);
    }
  }
}

async function pullOnce(): Promise<void> {
  let cursor = (await kvGet<number>("sync_cursor")) ?? 0;
  for (;;) {
    const res = await trpc.sync.pull.query({ cursor });
    if (res.events.length > 0) await useApp.getState().mergeRemote(res.events);
    if (res.nextCursor === cursor) break;
    cursor = res.nextCursor;
    await kvSet("sync_cursor", cursor);
    if (res.events.length < 500) break;
  }
}

/** One sync cycle with backoff. Safe to call from anywhere; coalesces. */
export async function syncNow(): Promise<void> {
  if (running) return;
  const tokens = await kvGet<AuthTokens>("auth_tokens");
  if (!tokens) return; // guest mode: nothing to sync against
  running = true;
  try {
    const delays = [0, 1000, 4000, 16000];
    for (let attempt = 0; attempt < delays.length; attempt++) {
      if (delays[attempt]! > 0) await new Promise((r) => setTimeout(r, delays[attempt]));
      try {
        await pushOnce();
        await pullOnce();
        return;
      } catch (err) {
        // 401 → try one token refresh, then keep backing off
        if (attempt === 0 && String(err).includes("UNAUTHORIZED")) {
          if (!(await refreshAuthIfNeeded())) return;
        }
      }
    }
  } finally {
    running = false;
  }
}

let interval: ReturnType<typeof setInterval> | null = null;

/** Install triggers (C3). Call once at app start. */
export function startSyncWorker(): void {
  void syncNow();
  window.addEventListener("online", () => void syncNow());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void syncNow();
  });
  if (!interval) interval = setInterval(() => void syncNow(), 5 * 60 * 1000);
}
