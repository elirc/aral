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
  replaceEvent: (oldId: string, replacement: ProgressEvent) => Promise<void>;
  rederive: () => void;
}

/** Mirror SQLite's INSERT OR IGNORE first-write-wins event-id behavior. */
export function appendUniqueEvents(
  existing: ProgressEvent[],
  incoming: ProgressEvent[],
): ProgressEvent[] {
  const seen = new Set(existing.map((event) => event.id));
  const fresh = incoming.filter((event) => {
    if (seen.has(event.id)) return false;
    seen.add(event.id);
    return true;
  });
  return fresh.length === 0 ? existing : [...existing, ...fresh];
}

// SQLite writes and their snapshot refresh form one ordered operation. Without
// this queue, two callers can read back and publish snapshots out of order.
let eventWriteTail: Promise<void> = Promise.resolve();

function enqueueEventWrite(operation: () => Promise<void>): Promise<void> {
  const result = eventWriteTail.then(operation, operation);
  eventWriteTail = result.catch(() => undefined);
  return result;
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
    set({ events: appendUniqueEvents([], events), derived: cached, ready: true });
    get().rederive();
  },

  record: (newEvents) =>
    enqueueEventWrite(async () => {
      let writeFailed = false;
      let writeError: unknown;
      try {
        await eventsDao.append(newEvents);
      } catch (error) {
        writeFailed = true;
        writeError = error;
      }

      // The DAO is authoritative: INSERT OR IGNORE may have retained a
      // different payload for an existing id, and a failed batch may have
      // persisted an earlier row before throwing.
      const persisted = await eventsDao.listAll();
      set({ events: appendUniqueEvents([], persisted) });
      get().rederive();
      await kvSet("derived_snapshot", get().derived);
      if (writeFailed) throw writeError;
    }),

  mergeRemote: (remote) =>
    enqueueEventWrite(async () => {
      let writeFailed = false;
      let writeError: unknown;
      try {
        await eventsDao.mergeRemote(remote);
      } catch (error) {
        writeFailed = true;
        writeError = error;
      }

      const persisted = await eventsDao.listAll();
      set({ events: appendUniqueEvents([], persisted) });
      get().rederive();
      await kvSet("derived_snapshot", get().derived);
      if (writeFailed) throw writeError;
    }),

  replaceEvent: (oldId, replacement) =>
    enqueueEventWrite(async () => {
      let writeFailed = false;
      let writeError: unknown;
      try {
        await eventsDao.replaceEvent(oldId, replacement);
      } catch (error) {
        writeFailed = true;
        writeError = error;
      }
      const persisted = await eventsDao.listAll();
      set({ events: appendUniqueEvents([], persisted) });
      get().rederive();
      await kvSet("derived_snapshot", get().derived);
      if (writeFailed) throw writeError;
    }),

  rederive: () => {
    const { events, bundle } = get();
    set({ derived: rebuildDerivedState(events, new Date(), currentTzOffsetMin(), bundle) });
  },
}));

/** Boot hydration: cached snapshot first, then authoritative re-reduce. */
export async function hydrateStore(): Promise<void> {
  return enqueueEventWrite(async () => {
    const [events, cached, tokens] = await Promise.all([
      eventsDao.listAll(),
      kvGet<DerivedState>("derived_snapshot"),
      kvGet("auth_tokens"),
    ]);
    useApp.getState().setLoggedIn(tokens !== null);
    useApp.getState().hydrate(events, cached);
  });
}
