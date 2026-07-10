import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { initTRPC, TRPCError } from "@trpc/server";
import { and, eq, gt, asc } from "drizzle-orm";
import { z } from "zod";
import { ProgressEvent } from "@aral/shared";
import {
  hashPassword,
  issueRefreshToken,
  revokeRefreshToken,
  rotateRefreshToken,
  signAccessToken,
  verifyPassword,
} from "./auth";
import { schema, type Db } from "./db";

// type alias (not interface) so it satisfies Record<string, unknown> for @hono/trpc-server
export type Ctx = {
  db: Db;
  userId: string | null;
  now: () => Date; // injectable clock for tests (§13 determinism)
  manifestPath: string;
};

const t = initTRPC.context<Ctx>().create();
const pub = t.procedure;
const authed = t.procedure.use(({ ctx, next }) => {
  if (!ctx.userId) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { ...ctx, userId: ctx.userId } });
});

const CLOCK_FUTURE_MS = 24 * 60 * 60 * 1000; // E5

async function issueTokens(db: Db, userId: string, now: Date) {
  return {
    accessToken: await signAccessToken(userId),
    refreshToken: await issueRefreshToken(db, userId, now),
  };
}

export const appRouter = t.router({
  auth: t.router({
    register: pub
      .input(z.object({ email: z.string().email(), password: z.string().min(8) }))
      .mutation(async ({ ctx, input }) => {
        const email = input.email.toLowerCase();
        const existing = await ctx.db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
        if (existing.length > 0) throw new TRPCError({ code: "CONFLICT", message: "email already registered" });
        const userId = randomUUID();
        await ctx.db.insert(schema.users).values({
          id: userId,
          email,
          passwordHash: await hashPassword(input.password),
          createdAt: ctx.now().toISOString(),
        });
        return issueTokens(ctx.db, userId, ctx.now());
      }),

    login: pub
      .input(z.object({ email: z.string().email(), password: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const [user] = await ctx.db.select().from(schema.users).where(eq(schema.users.email, input.email.toLowerCase()));
        if (!user || !(await verifyPassword(user.passwordHash, input.password)))
          throw new TRPCError({ code: "UNAUTHORIZED", message: "invalid email or password" });
        return issueTokens(ctx.db, user.id, ctx.now());
      }),

    refresh: pub
      .input(z.object({ refreshToken: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const userId = await rotateRefreshToken(ctx.db, input.refreshToken, ctx.now());
        if (!userId) throw new TRPCError({ code: "UNAUTHORIZED", message: "invalid refresh token" });
        return issueTokens(ctx.db, userId, ctx.now());
      }),

    logout: pub
      .input(z.object({ refreshToken: z.string() }))
      .mutation(async ({ ctx, input }) => {
        await revokeRefreshToken(ctx.db, input.refreshToken, ctx.now());
        return { ok: true };
      }),
  }),

  sync: t.router({
    push: authed
      .input(z.object({ events: z.array(ProgressEvent).max(500) }))
      .mutation(async ({ ctx, input }) => {
        const accepted: string[] = [];
        const rejected: { id: string; reason: string }[] = [];
        const limit = ctx.now().getTime() + CLOCK_FUTURE_MS;
        for (const ev of input.events) {
          if (Date.parse(ev.occurredAt) > limit) {
            rejected.push({ id: ev.id, reason: "clock_future" });
            continue;
          }
          await ctx.db
            .insert(schema.events)
            .values({
              id: ev.id,
              userId: ctx.userId!,
              kind: ev.kind,
              payload: ev,
              occurredAt: ev.occurredAt,
              receivedAt: ctx.now().toISOString(),
            })
            .onConflictDoNothing({ target: schema.events.id }); // E3: duplicates ignored
          accepted.push(ev.id);
        }
        return { accepted, rejected };
      }),

    pull: authed
      .input(z.object({ cursor: z.number().int().min(0) }))
      .query(async ({ ctx, input }) => {
        const rows = await ctx.db
          .select({ seq: schema.events.seq, payload: schema.events.payload })
          .from(schema.events)
          .where(and(eq(schema.events.userId, ctx.userId!), gt(schema.events.seq, input.cursor)))
          .orderBy(asc(schema.events.seq))
          .limit(500);
        return {
          events: rows.map((r) => ProgressEvent.parse(r.payload)),
          nextCursor: rows.length > 0 ? rows[rows.length - 1]!.seq : input.cursor,
        };
      }),
  }),

  content: t.router({
    manifest: pub.query(({ ctx }) => {
      if (!existsSync(ctx.manifestPath))
        throw new TRPCError({ code: "NOT_FOUND", message: "content not built" });
      return z
        .object({ latestVersion: z.number().int(), url: z.string() })
        .parse(JSON.parse(readFileSync(ctx.manifestPath, "utf8")));
    }),
  }),
});

export type AppRouter = typeof appRouter;
