import type { ProgressEvent } from "@aral/shared";
import { kvGet, kvSet } from "@/db/dao/kv";

export function newUuid(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

let deviceId: string | null = null;

/** Stable per-install id (spec §7 EventBase.deviceId). */
export async function getDeviceId(): Promise<string> {
  if (deviceId) return deviceId;
  const existing = await kvGet<string>("device_id");
  if (existing) return (deviceId = existing);
  deviceId = newUuid();
  await kvSet("device_id", deviceId);
  return deviceId;
}

/** +east of UTC, per DECISIONS D1. */
export function currentTzOffsetMin(now = new Date()): number {
  return -now.getTimezoneOffset();
}

/** ISO 8601 with the device's UTC offset, e.g. 2026-07-09T21:30:00.000+08:00 */
export function isoWithOffset(now = new Date()): string {
  const tz = currentTzOffsetMin(now);
  const local = new Date(now.getTime() + tz * 60_000);
  const base = local.toISOString().slice(0, -1); // strip Z
  const sign = tz >= 0 ? "+" : "-";
  const abs = Math.abs(tz);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${base}${sign}${hh}:${mm}`;
}

/** Base fields for a new event, stamped with the device clock. */
export async function eventBase(): Promise<
  Pick<ProgressEvent, "id" | "deviceId" | "occurredAt" | "tzOffsetMin">
> {
  const now = new Date();
  return {
    id: newUuid(),
    deviceId: await getDeviceId(),
    occurredAt: isoWithOffset(now),
    tzOffsetMin: currentTzOffsetMin(now),
  };
}
