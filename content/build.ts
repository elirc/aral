import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "js-yaml";
import { compile, type Sources } from "./compile";

/**
 * Content build CLI (spec §6): YAML -> dist/bundle-v{N}.json + dist/audio/.
 * Exits 1 listing every lint violation. Missing audio clips get a 0.4s
 * silent placeholder generated with ffmpeg-static (approved for content build).
 */

const root = dirname(fileURLToPath(import.meta.url));
const srcDir = join(root, "course-en-tl");
const audioSrcDir = join(srcDir, "audio");
const distDir = join(root, "dist");

function readYaml(path: string): unknown {
  return load(readFileSync(path, "utf8"));
}

const sources: Sources = {
  course: readYaml(join(srcDir, "course.yaml")),
  vocab: readYaml(join(srcDir, "vocab.yaml")),
  sentences: readYaml(join(srcDir, "sentences.yaml")),
  units: readdirSync(join(srcDir, "units"))
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => readYaml(join(srcDir, "units", f))),
};

const { bundle, errors } = compile(sources);
if (!bundle) {
  console.error(`content build FAILED with ${errors.length} violation(s):`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}

mkdirSync(join(distDir, "audio"), { recursive: true });
writeFileSync(join(distDir, `bundle-v${bundle.version}.json`), JSON.stringify(bundle, null, 2));
writeFileSync(
  join(distDir, "manifest.json"),
  JSON.stringify({ latestVersion: bundle.version, url: `/bundles/bundle-v${bundle.version}.json` }, null, 2),
);

// audio: copy real clips; generate silent placeholders for the rest
let copied = 0;
let generated = 0;
let ffmpeg: string | null = null;
try {
  ffmpeg = (await import("ffmpeg-static")).default as string | null;
} catch {
  ffmpeg = null;
}
for (const [ref, rel] of Object.entries(bundle.audio)) {
  const src = join(audioSrcDir, `${ref}.mp3`);
  const dest = join(distDir, rel);
  if (existsSync(src)) {
    copyFileSync(src, dest);
    copied++;
  } else if (ffmpeg && !existsSync(dest)) {
    execFileSync(ffmpeg, [
      "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono",
      "-t", "0.4", "-q:a", "9", "-y", dest,
    ], { stdio: "pipe" });
    generated++;
  }
}

const lessons = bundle.units.reduce((n, u) => n + u.lessons.length, 0);
console.log(
  `✓ bundle-v${bundle.version}.json: ${bundle.units.length} unit(s), ${lessons} lessons, ` +
    `${Object.keys(bundle.exercises).length} exercises, ${Object.keys(bundle.audio).length} audio refs ` +
    `(${copied} real, ${generated} placeholder)`,
);
