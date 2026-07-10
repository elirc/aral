import { createReadStream, existsSync, statSync } from "node:fs";
import { join, normalize } from "node:path";
import { Readable } from "node:stream";
import { trpcServer } from "@hono/trpc-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { verifyAccessToken } from "./auth";
import { initDb, type Db } from "./db";
import { appRouter, type Ctx } from "./router";

export interface AppOptions {
  db: Db;
  bundlesDir: string; // content/dist
  now?: () => Date;
}

const MIME: Record<string, string> = {
  ".json": "application/json",
  ".mp3": "audio/mpeg",
};

export async function buildApp(opts: AppOptions): Promise<Hono> {
  await initDb(opts.db);
  const now = opts.now ?? (() => new Date());
  const app = new Hono();
  app.use("*", cors());

  app.get("/health", (c) => c.json({ ok: true }));

  // static bundle files (§4.4 exception)
  app.get("/bundles/*", (c) => {
    const rel = normalize(c.req.path.replace(/^\/bundles\//, "")).replace(/^([./\\])+/, "");
    const path = join(opts.bundlesDir, rel);
    if (!path.startsWith(opts.bundlesDir) || !existsSync(path) || !statSync(path).isFile())
      return c.notFound();
    const ext = path.slice(path.lastIndexOf("."));
    return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, {
      headers: {
        "content-type": MIME[ext] ?? "application/octet-stream",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  });

  app.use(
    "/trpc/*",
    trpcServer({
      router: appRouter,
      createContext: async (_opts, c): Promise<Ctx> => {
        const header = c.req.header("authorization");
        const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
        return {
          db: opts.db,
          userId: token ? await verifyAccessToken(token) : null,
          now,
          manifestPath: join(opts.bundlesDir, "manifest.json"),
        };
      },
    }),
  );

  return app;
}
