import { createTRPCClient, httpBatchLink, TRPCClientError } from "@trpc/client";
import { beforeEach, describe, expect, it } from "vitest";
import type { Hono } from "hono";
import type { ProgressEvent } from "@aral/shared";
import { buildApp } from "../src/app";
import { createDb } from "../src/db";
import type { AppRouter } from "../src/router";

const NOW = new Date("2026-07-09T12:00:00Z");

function makeClient(app: Hono, token?: () => string | null) {
  return createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url: "http://test.local/trpc",
        fetch: async (input, init) =>
          app.request(input instanceof Request ? input : String(input), init),
        headers: () => {
          const t = token?.();
          return t ? { authorization: `Bearer ${t}` } : {};
        },
      }),
    ],
  });
}

function event(n: number, overrides: Partial<ProgressEvent> = {}): ProgressEvent {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    deviceId: "dev-a",
    occurredAt: "2026-07-09T10:00:00+00:00",
    tzOffsetMin: 0,
    kind: "heart_lost",
    ...overrides,
  } as ProgressEvent;
}

describe("server integration (in-memory libsql)", () => {
  let app: Hono;
  let accessToken: string | null = null;
  let client: ReturnType<typeof makeClient>;

  beforeEach(async () => {
    app = await buildApp({ db: createDb(":memory:"), bundlesDir: "/nonexistent", now: () => NOW });
    accessToken = null;
    client = makeClient(app, () => accessToken);
  });

  it("registers, logs in, and rejects duplicate registration", async () => {
    const reg = await client.auth.register.mutate({ email: "a@b.co", password: "password1" });
    expect(reg.accessToken).toBeTruthy();
    expect(reg.refreshToken).toBeTruthy();
    await expect(
      client.auth.register.mutate({ email: "a@b.co", password: "password1" }),
    ).rejects.toThrow(/already registered/);
    const login = await client.auth.login.mutate({ email: "a@b.co", password: "password1" });
    expect(login.accessToken).toBeTruthy();
    await expect(
      client.auth.login.mutate({ email: "a@b.co", password: "wrong-pass" }),
    ).rejects.toThrow();
  });

  it("rotates refresh tokens: old token single-use", async () => {
    const reg = await client.auth.register.mutate({ email: "a@b.co", password: "password1" });
    const fresh = await client.auth.refresh.mutate({ refreshToken: reg.refreshToken });
    expect(fresh.refreshToken).not.toBe(reg.refreshToken);
    // the old token was revoked by rotation
    await expect(client.auth.refresh.mutate({ refreshToken: reg.refreshToken })).rejects.toThrow();
    // the new one still works
    await expect(client.auth.refresh.mutate({ refreshToken: fresh.refreshToken })).resolves.toBeTruthy();
  });

  it("requires auth for sync", async () => {
    await expect(client.sync.push.mutate({ events: [event(1)] })).rejects.toThrow(
      TRPCClientError,
    );
  });

  it("push is idempotent: duplicate events accepted but deduped", async () => {
    const reg = await client.auth.register.mutate({ email: "a@b.co", password: "password1" });
    accessToken = reg.accessToken;
    const ev = event(1);
    const first = await client.sync.push.mutate({ events: [ev] });
    expect(first.accepted).toEqual([ev.id]);
    const second = await client.sync.push.mutate({ events: [ev, event(2)] });
    expect(second.accepted).toContain(ev.id); // accepted-but-deduped
    const pulled = await client.sync.pull.query({ cursor: 0 });
    expect(pulled.events).toHaveLength(2); // not 3
  });

  it("rejects events >24h in the server future (E5)", async () => {
    const reg = await client.auth.register.mutate({ email: "a@b.co", password: "password1" });
    accessToken = reg.accessToken;
    const future = event(3, { occurredAt: "2026-07-11T12:00:01+00:00" });
    const ok = event(4, { occurredAt: "2026-07-10T11:59:00+00:00" }); // <24h ahead is fine
    const res = await client.sync.push.mutate({ events: [future, ok] });
    expect(res.rejected).toEqual([{ id: future.id, reason: "clock_future" }]);
    expect(res.accepted).toEqual([ok.id]);
  });

  it("pull pages by cursor and users are isolated", async () => {
    const a = await client.auth.register.mutate({ email: "a@b.co", password: "password1" });
    accessToken = a.accessToken;
    await client.sync.push.mutate({ events: [event(1), event(2), event(3)] });
    const page = await client.sync.pull.query({ cursor: 0 });
    expect(page.events).toHaveLength(3);
    const empty = await client.sync.pull.query({ cursor: page.nextCursor });
    expect(empty.events).toHaveLength(0);
    expect(empty.nextCursor).toBe(page.nextCursor);

    // second user sees none of user A's events
    const b = await client.auth.register.mutate({ email: "b@b.co", password: "password1" });
    accessToken = b.accessToken;
    const bPage = await client.sync.pull.query({ cursor: 0 });
    expect(bPage.events).toHaveLength(0);
  });

  it("serves /health and 404s unknown bundles", async () => {
    const health = await app.request("http://test.local/health");
    expect(await health.json()).toEqual({ ok: true });
    const missing = await app.request("http://test.local/bundles/nope.json");
    expect(missing.status).toBe(404);
  });
});
