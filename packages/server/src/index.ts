import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app";
import { createDb } from "./db";
import { serve } from "./node-adapter";

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 8787);
const dataDir = resolve(here, "..", "data");
mkdirSync(dataDir, { recursive: true });
const dbUrl = process.env.DATABASE_URL ?? `file:${join(dataDir, "aral.db").replace(/\\/g, "/")}`;
const bundlesDir = process.env.BUNDLES_DIR ?? resolve(here, "..", "..", "..", "content", "dist");

const app = await buildApp({ db: createDb(dbUrl), bundlesDir });
serve(app.fetch, port);
console.log(`aral server listening on :${port} (db: ${dbUrl})`);
