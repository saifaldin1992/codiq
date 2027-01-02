/**
 * Guard — ق-239, ق-574: no repeating timer in the backend.
 *
 * WHY A RATCHET. The worker once grew to nine `setInterval`s, one at a time, each reasonable on its
 * own. Their union kept the database awake 100% of the day, and nothing failed: Neon simply never
 * slept, and the month's hours ran out. A tenth would cost the same silence.
 *
 * Whatever repeats is a job in `src/jobs/list.ts`, and Cloudflare's clock calls for it
 * (deploy/cloudflare/wrangler.jsonc): a clock inside the server stops when the server sleeps, and
 * there are as many of them as there are servers.
 *
 * `setTimeout` IS NOT BANNED: it waits for one known moment, like the hour of a message.
 *
 * Run: pnpm workertimers:guard
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const srcDir = resolve(here, "..", "src");
const serverDir = resolve(root, "server");

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (entry.endsWith(".ts") && !entry.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

const files = [...walk(srcDir), ...walk(serverDir)];
const violations = [];

for (const file of files) {
  const key = relative(root, file).split("\\").join("/");
  const source = readFileSync(file, "utf8");
  // Comments may name it: a guard that cannot tell code from the comment explaining it teaches
  // people to stop writing the comment.
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
  if (!/\bsetInterval\s*\(/.test(code)) continue;
  violations.push(
    `${key} — holds a repeating timer. Add a job to src/jobs/list.ts instead: Cloudflare's clock calls for it (ق-574).`
  );
}

if (violations.length) {
  console.error(JSON.stringify({ suite: "worker-timers", status: "failed", violations }, null, 2));
  process.exit(1);
}

console.log(
  JSON.stringify({ suite: "worker-timers", status: "passed", filesScanned: files.length })
);
