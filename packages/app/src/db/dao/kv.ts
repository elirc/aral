import { persist, query, run } from "../sqlite";

export async function kvGet<T>(key: string): Promise<T | null> {
  const rows = await query<{ value: string }>("SELECT value FROM kv WHERE key = ?", [key]);
  if (rows.length === 0) return null;
  try {
    return JSON.parse(rows[0]!.value) as T;
  } catch {
    return null;
  }
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  if (value === null || value === undefined) {
    await run("DELETE FROM kv WHERE key = ?", [key]);
  } else {
    await run(
      "INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [key, JSON.stringify(value)],
    );
  }
  await persist();
}
