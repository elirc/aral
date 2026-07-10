import { ProgressEvent } from "@aral/shared";
import { persist, query, run } from "../sqlite";

/** Append-only local event log (spec §7). */

export async function append(events: ProgressEvent[]): Promise<void> {
  for (const ev of events) {
    await run(
      "INSERT OR IGNORE INTO events (id, payload, occurred_at, synced) VALUES (?, ?, ?, 0)",
      [ev.id, JSON.stringify(ev), ev.occurredAt],
    );
  }
  await persist();
}

/** Insert events that arrived from the server (already synced). */
export async function mergeRemote(events: ProgressEvent[]): Promise<void> {
  for (const ev of events) {
    await run(
      "INSERT OR IGNORE INTO events (id, payload, occurred_at, synced) VALUES (?, ?, ?, 1)",
      [ev.id, JSON.stringify(ev), ev.occurredAt],
    );
  }
  await persist();
}

export async function listUnsynced(): Promise<ProgressEvent[]> {
  const rows = await query<{ payload: string }>(
    "SELECT payload FROM events WHERE synced = 0 ORDER BY occurred_at, id",
  );
  return rows.map((r) => ProgressEvent.parse(JSON.parse(r.payload)));
}

export async function markSynced(ids: string[]): Promise<void> {
  for (const id of ids) {
    await run("UPDATE events SET synced = 1 WHERE id = ?", [id]);
  }
  await persist();
}

/** Replace a clock-future event the server rejected (E5): new id, clamped time. */
export async function replaceEvent(oldId: string, replacement: ProgressEvent): Promise<void> {
  await run("DELETE FROM events WHERE id = ?", [oldId]);
  await append([replacement]);
}

export async function listAll(): Promise<ProgressEvent[]> {
  const rows = await query<{ payload: string }>(
    "SELECT payload FROM events ORDER BY occurred_at, id",
  );
  return rows.map((r) => ProgressEvent.parse(JSON.parse(r.payload)));
}
