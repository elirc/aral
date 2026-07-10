import { Capacitor } from "@capacitor/core";
import {
  CapacitorSQLite,
  SQLiteConnection,
  type SQLiteDBConnection,
} from "@capacitor-community/sqlite";

/**
 * Client SQLite (spec §2/§4.1): the device DB is the source of truth.
 * Native uses the Capacitor plugin directly; web uses its jeep-sqlite path
 * (sql.js + IndexedDB persistence) — not hand-rolled.
 *
 * ALL SQL in the app lives in db/ (C2). Screens/components never import this.
 */

const DB_NAME = "aral";
const SCHEMA = `
CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  synced INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS events_synced ON events(synced);
CREATE TABLE IF NOT EXISTS bundles (
  version INTEGER PRIMARY KEY,
  json TEXT NOT NULL
);
`;

const sqlite = new SQLiteConnection(CapacitorSQLite);
let db: SQLiteDBConnection | null = null;
const isWeb = () => Capacitor.getPlatform() === "web";

export async function initDb(): Promise<void> {
  if (db) return;
  if (isWeb()) {
    const { defineCustomElements } = await import("jeep-sqlite/loader");
    defineCustomElements(window);
    if (!document.querySelector("jeep-sqlite")) {
      document.body.appendChild(document.createElement("jeep-sqlite"));
    }
    await customElements.whenDefined("jeep-sqlite");
    await sqlite.initWebStore();
  }
  db = await sqlite.createConnection(DB_NAME, false, "no-encryption", 1, false);
  await db.open();
  await db.execute(SCHEMA);
  await persist();
}

function conn(): SQLiteDBConnection {
  if (!db) throw new Error("initDb() has not completed");
  return db;
}

export async function run(sql: string, params: unknown[] = []): Promise<void> {
  await conn().run(sql, params as never[]);
}

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const res = await conn().query(sql, params as never[]);
  return (res.values ?? []) as T[];
}

/** Flush the web store to IndexedDB. No-op on native (writes are durable). */
export async function persist(): Promise<void> {
  if (isWeb() && db) await sqlite.saveToStore(DB_NAME);
}

/** R10 "delete local data": drop everything and re-create empty schema. */
export async function wipeDb(): Promise<void> {
  await run("DELETE FROM events");
  await run("DELETE FROM kv");
  await run("DELETE FROM bundles");
  await persist();
}
