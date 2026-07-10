import { useApp } from "@/state/store";

/**
 * Settings live in the event log (settings_changed) and derive into
 * DerivedState.settings; no localStorage anywhere (§4.4).
 */
export function useSetting(key: string, fallback: string): string {
  return useApp((s) => s.derived?.settings[key] ?? fallback);
}
