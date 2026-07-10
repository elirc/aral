import type { ProgressEvent } from "@aral/shared";
import { eventBase } from "./device";
import { useApp } from "@/state/store";
import { syncNow } from "@/db/sync/outbox";

/** Convenience constructors: build event → local DB → derived state → sync. */

// Omit must distribute over the event union to keep variant-specific fields
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

async function recordEvent(
  partial: DistributiveOmit<ProgressEvent, "id" | "deviceId" | "occurredAt" | "tzOffsetMin">,
): Promise<void> {
  const ev = { ...(await eventBase()), ...partial } as ProgressEvent;
  await useApp.getState().record([ev]);
  void syncNow(); // background (C3); no await — never blocks UI
}

export const record = {
  lessonCompleted: (lessonId: string, perfect: boolean, xp: number) =>
    recordEvent({ kind: "lesson_completed", lessonId, perfect, xp }),
  reviewCompleted: (itemCount: number, xp: number) =>
    recordEvent({ kind: "review_completed", itemCount, xp }),
  reviewGraded: (itemType: "vocab" | "sentence", itemId: string, grade: "again" | "hard" | "good" | "easy") =>
    recordEvent({ kind: "review_graded", itemType, itemId, grade }),
  heartLost: () => recordEvent({ kind: "heart_lost" }),
  heartsRefilled: (source: "review" | "regen" | "ad") =>
    recordEvent({ kind: "hearts_refilled", source }),
  streakFreezeEarned: () => recordEvent({ kind: "streak_freeze_earned" }),
  settingsChanged: (key: string, value: string) =>
    recordEvent({ kind: "settings_changed", key, value }),
};
