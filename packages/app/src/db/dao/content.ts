import { Bundle } from "@aral/shared";
import { persist, query, run } from "../sqlite";

export async function saveBundle(bundle: Bundle): Promise<void> {
  await run("INSERT OR REPLACE INTO bundles (version, json) VALUES (?, ?)", [
    bundle.version,
    JSON.stringify(bundle),
  ]);
  await persist();
}

export async function loadLatestBundle(): Promise<Bundle | null> {
  const rows = await query<{ json: string }>(
    "SELECT json FROM bundles ORDER BY version DESC LIMIT 1",
  );
  if (rows.length === 0) return null;
  const parsed = Bundle.safeParse(JSON.parse(rows[0]!.json));
  return parsed.success ? parsed.data : null;
}
