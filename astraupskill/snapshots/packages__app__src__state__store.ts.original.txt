import { create } from "zustand";
import {
  rebuildDerivedState,
  type Bundle,
  type DerivedState,
  type ProgressEvent,
} from "@aral/shared";
import * as eventsDao from "@/db/dao/events";
import { kvGet, kvSet } from "@/db/dao/kv";
import { currentTzOffsetMin } from "@/lib/device";

/**
 * App state. Derived progress is a pure function of the local event log
 * (§7 E2): the cached snapshot is stored in kv for fast boot, and any update
 * re-reduces the ordered log (DECISIONS: incremental = ordered re-reduce —
 * O(events) is well under the 50ms budget at this scale).
 */

interface AppState {
  ready: boolean;
  bundle: Bundle | null;
  derived: DerivedState | null;
  events: ProgressEvent[];
  loggedIn: boolean;
  setBundle: (bundle: Bundle) => void;
  setLoggedIn: (v: boolean) => void;
  /** hydrate events + snapshot from the DB at boot */
  hydrate: (events: ProgressEvent[], cached: DerivedState | null) => void;
  /** append events: DB write + re-derive + persist snapshot */
  record: (events: ProgressEvent[]) => Promise<void>;
  /** merge server events (already synced) and re-derive */
  mergeRemote: (events: ProgressEvent[]) => Promise<void>;
  rederive: () => void;
}

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  bundle: null,
  derived: null,
  events: [],
  loggedIn: false,

  setBundle: (bundle) => {
    set({ bundle });
    get().rederive();
  },

  setLoggedIn: (loggedIn) => set({ loggedIn }),

  hydrate: (events, cached) => {
    set({ events, derived: cached, ready: true });
    get().rederive();
  },

  record: async (newEvents) => {
    await eventsDao.append(newEvents);
    set({ events: [...get().events, ...newEvents] });
    get().rederive();
    await kvSet("derived_snapshot", get().derived);
  },

  mergeRemote: async (remote) => {
    const known = new Set(get().events.map((e) => e.id));
    const fresh = remote.filter((e) => !known.has(e.id));
    if (fresh.length === 0) return;
    await eventsDao.mergeRemote(fresh);
    set({ events: [...get().events, ...fresh] });
    get().rederive();
    await kvSet("derived_snapshot", get().derived);
  },

  rederive: () => {
    const { events, bundle } = get();
    set({ derived: rebuildDerivedState(events, new Date(), currentTzOffsetMin(), bundle) });
  },
}));

/** Boot hydration: cached snapshot first, then authoritative re-reduce. */
export async function hydrateStore(): Promise<void> {
  const [events, cached, tokens] = await Promise.all([
    eventsDao.listAll(),
    kvGet<DerivedState>("derived_snapshot"),
    kvGet("auth_tokens"),
  ]);
  useApp.getState().setLoggedIn(tokens !== null);
  useApp.getState().hydrate(events, cached);
}
