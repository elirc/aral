import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProgressEvent } from "@aral/shared";

const dao = vi.hoisted(() => {
  const persisted = new Map<string, ProgressEvent>();
  return {
    persisted,
    append: vi.fn(async (events: ProgressEvent[]) => {
      for (const event of events) {
        if (!persisted.has(event.id)) persisted.set(event.id, event);
      }
    }),
    mergeRemote: vi.fn(async (events: ProgressEvent[]) => {
      for (const event of events) {
        if (!persisted.has(event.id)) persisted.set(event.id, event);
      }
    }),
    listAll: vi.fn(async () => [...persisted.values()]),
    replaceEvent: vi.fn(async (oldId: string, replacement: ProgressEvent) => {
      persisted.delete(oldId);
      persisted.set(replacement.id, replacement);
    }),
  };
});

vi.mock("@/db/dao/events", () => ({
  append: dao.append,
  mergeRemote: dao.mergeRemote,
  listAll: dao.listAll,
  replaceEvent: dao.replaceEvent,
}));
vi.mock("@/db/dao/kv", () => ({
  kvGet: vi.fn(async () => null),
  kvSet: vi.fn(async () => undefined),
}));
vi.mock("@/lib/device", () => ({ currentTzOffsetMin: () => 0 }));

import { hydrateStore, useApp } from "./store";

const completion: ProgressEvent = {
  id: "00000000-0000-4000-8000-000000000001",
  deviceId: "device-a",
  occurredAt: "2026-07-09T10:00:00Z",
  tzOffsetMin: 0,
  kind: "lesson_completed",
  lessonId: "lesson-1",
  perfect: true,
  xp: 15,
};

describe("event store idempotency against a stateful first-write-wins DAO fixture", () => {
  beforeEach(() => {
    dao.persisted.clear();
    dao.append.mockClear();
    dao.mergeRemote.mockClear();
    dao.listAll.mockClear();
    dao.replaceEvent.mockClear();
    useApp.setState({
      ready: true,
      bundle: null,
      derived: null,
      events: [],
      loggedIn: false,
    });
  });

  it("keeps the in-memory log consistent with the DAO across retry and reload", async () => {
    await useApp.getState().record([completion]);
    await useApp.getState().record([{ ...completion }]);

    expect(useApp.getState().events).toEqual([completion]);
    expect(useApp.getState().derived?.xp.total).toBe(15);

    useApp.getState().hydrate([completion], null);
    expect(useApp.getState().events).toEqual([completion]);
    expect(useApp.getState().derived?.xp.total).toBe(15);
  });

  it("queues clock correction and hydration behind a pending record without a remote pull", async () => {
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => { release = resolve; });
    dao.append.mockImplementationOnce(async (events: ProgressEvent[]) => {
      for (const event of events) dao.persisted.set(event.id, event);
      await blocked;
    });
    const replacement = { ...completion, id: "corrected-id", occurredAt: "2026-07-08T10:00:00Z" };
    const record = useApp.getState().record([completion]);
    const correction = useApp.getState().replaceEvent(completion.id, replacement);
    const hydration = hydrateStore();
    await vi.waitFor(() => expect(dao.append).toHaveBeenCalledTimes(1));
    expect(dao.replaceEvent).not.toHaveBeenCalled();
    expect(dao.listAll).not.toHaveBeenCalled();
    release();
    await Promise.all([record, correction, hydration]);
    expect(useApp.getState().events).toEqual([replacement]);
    expect(useApp.getState().derived?.xp.total).toBe(15);
  });

  it("keeps the first in-memory payload for a conflicting duplicate id", async () => {
    await useApp.getState().record([completion]);
    await useApp.getState().record([{ ...completion, lessonId: "conflict", xp: 999 }]);

    expect(useApp.getState().events).toEqual([completion]);
    expect(useApp.getState().derived?.completedLessonIds).toEqual(["lesson-1"]);
  });

  it("serializes competing records and reloads the payload the DAO retained", async () => {
    let releaseFirst!: () => void;
    const firstBlocked = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    dao.append.mockImplementationOnce(async (events: ProgressEvent[]) => {
      for (const event of events) dao.persisted.set(event.id, event);
      await firstBlocked;
    });

    const first = useApp.getState().record([completion]);
    const conflicting = { ...completion, lessonId: "conflict", xp: 999 };
    const second = useApp.getState().record([conflicting]);
    await vi.waitFor(() => expect(dao.append).toHaveBeenCalledTimes(1));
    releaseFirst();
    await Promise.all([first, second]);

    expect(dao.append).toHaveBeenCalledTimes(2);
    expect(useApp.getState().events).toEqual([completion]);
    expect(useApp.getState().derived?.xp.total).toBe(15);
  });

  it("reconciles a partially persisted write before surfacing its failure", async () => {
    dao.append.mockImplementationOnce(async (events: ProgressEvent[]) => {
      dao.persisted.set(events[0]!.id, events[0]!);
      throw new Error("simulated persistence failure");
    });

    await expect(useApp.getState().record([completion])).rejects.toThrow(
      "simulated persistence failure",
    );
    expect(useApp.getState().events).toEqual([completion]);

    await useApp
      .getState()
      .record([{ ...completion, lessonId: "conflict", xp: 999 }]);
    expect(useApp.getState().events).toEqual([completion]);
  });

  it("orders remote merges behind local writes and publishes one authoritative snapshot", async () => {
    let releaseLocal!: () => void;
    const localBlocked = new Promise<void>((resolve) => {
      releaseLocal = resolve;
    });
    dao.append.mockImplementationOnce(async (events: ProgressEvent[]) => {
      for (const event of events) dao.persisted.set(event.id, event);
      await localBlocked;
    });
    const remote: ProgressEvent = {
      ...completion,
      id: "00000000-0000-4000-8000-000000000002",
      lessonId: "lesson-2",
      xp: 10,
    };

    const localWrite = useApp.getState().record([completion]);
    const remoteWrite = useApp.getState().mergeRemote([remote]);
    await vi.waitFor(() => expect(dao.append).toHaveBeenCalledTimes(1));
    expect(dao.mergeRemote).not.toHaveBeenCalled();
    releaseLocal();
    await Promise.all([localWrite, remoteWrite]);

    expect(useApp.getState().events).toEqual([completion, remote]);
    expect(useApp.getState().derived?.xp.total).toBe(25);
  });
});
