import type { Bundle } from "@aral/shared";
import { bundleFileUrl } from "./trpc";

/** Audio playback via HTMLAudioElement from cached bundle files (C4). */

export function audioUrlForRef(bundle: Bundle, ref: string): string | null {
  const rel = bundle.audio[ref];
  return rel ? bundleFileUrl(rel) : null;
}

export function playRef(bundle: Bundle | null, ref: string | undefined): void {
  if (!bundle || !ref) return;
  const url = audioUrlForRef(bundle, ref);
  if (!url) return;
  const el = new Audio(url);
  void el.play().catch(() => {
    // placeholder/missing clip or autoplay policy — non-fatal
  });
}

/** Preload the next exercise's audio during the feedback state (C4). */
export function preloadRef(bundle: Bundle | null, ref: string | undefined): void {
  if (!bundle || !ref) return;
  const url = audioUrlForRef(bundle, ref);
  if (!url) return;
  const el = new Audio();
  el.preload = "auto";
  el.src = url;
}
