import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export type Db = ReturnType<typeof createDb>;
export { schema };

export function createDb(url: string) {
  const client: Client = createClient({ url });
  return drizzle(client, { schema });
}

/** Idempotent schema init — mirrors db/migrations/0000_init.sql. */
export async function initDb(db: Db): Promise<void> {
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      revoked_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS events (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL,
      payload TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      received_at TEXT NOT NULL
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS events_id_unique ON events(id)`,
    `CREATE INDEX IF NOT EXISTS events_user_seq ON events(user_id, seq)`,
  ];
  for (const sql of statements) await db.run(sql);
}
