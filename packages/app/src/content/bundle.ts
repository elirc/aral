import { Bundle } from "@aral/shared";
import { loadLatestBundle, saveBundle } from "@/db/dao/content";
import { API_URL, bundleFileUrl, trpc } from "@/lib/trpc";
import { useApp } from "@/state/store";

/**
 * Content bundle lifecycle (§6, R8): download once, store in SQLite, play
 * offline forever. Newer versions swap in the background (never block play).
 */

export async function loadOrDownloadBundle(): Promise<Bundle | null> {
  const cached = await loadLatestBundle();
  if (cached) {
    useApp.getState().setBundle(cached);
    void checkForNewerBundle(cached.version); // background, non-blocking
    return cached;
  }
  try {
    const bundle = await downloadLatest();
    useApp.getState().setBundle(bundle);
    return bundle;
  } catch {
    return null; // offline before first download: Path shows a retry prompt
  }
}

async function downloadLatest(): Promise<Bundle> {
  const manifest = await trpc.content.manifest.query();
  const res = await fetch(`${API_URL}${manifest.url}`); // manifest.url is an absolute path
  if (!res.ok) throw new Error(`bundle download failed: ${res.status}`);
  const bundle = Bundle.parse(await res.json());
  await saveBundle(bundle);
  void prefetchAudio(bundle);
  return bundle;
}

async function checkForNewerBundle(currentVersion: number): Promise<void> {
  try {
    const manifest = await trpc.content.manifest.query();
    if (manifest.latestVersion > currentVersion) {
      const bundle = await downloadLatest();
      useApp.getState().setBundle(bundle);
    }
  } catch {
    // offline — fine
  }
}

/**
 * Warm the Workbox CacheFirst runtime cache with every audio clip so lessons
 * are fully offline after first download (R8, DECISIONS D12).
 */
async function prefetchAudio(bundle: Bundle): Promise<void> {
  for (const rel of Object.values(bundle.audio)) {
    try {
      await fetch(bundleFileUrl(rel));
    } catch {
      // non-fatal: retried implicitly next time the clip plays
    }
  }
}
