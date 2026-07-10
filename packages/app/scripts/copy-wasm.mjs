// jeep-sqlite (the @capacitor-community/sqlite web path) loads sql-wasm.wasm
// from /assets/. Copy it from the transitive sql.js dependency into public/.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dest = join(here, "..", "public", "assets", "sql-wasm.wasm");
mkdirSync(dirname(dest), { recursive: true });

// walk up until a node_modules containing sql.js is found (npm hoists to root)
let src = null;
for (let dir = here; dir !== dirname(dir); dir = dirname(dir)) {
  const candidate = join(dir, "node_modules", "sql.js", "dist", "sql-wasm.wasm");
  if (existsSync(candidate)) {
    src = candidate;
    break;
  }
}

if (!src) {
  console.error("sql-wasm.wasm not found in any node_modules/sql.js");
  process.exit(1);
}
copyFileSync(src, dest);
console.log(`copied ${src} -> public/assets/sql-wasm.wasm`);
