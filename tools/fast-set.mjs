/**
 * ق-361 — the fast set: what a push to a working branch must pass, in minutes, not the hour
 * the full integration job takes.
 *
 * It is made of:
 *   - the type check and the lint ratchet;
 *   - every unit test: any package script whose name ends «:unit», so a new one joins itself;
 *   - every guard proven in tools/guard-proofs.json, except the two that read the build;
 *   - the suites that hold the lines a slip must never cross, listed in tools/fast-set.json:
 *     one store never sees another's rows, a permission is the permission, and guessing a
 *     password or a code is metered.
 *
 * Everything runs even after a failure, so one push shows every problem at once. The full set
 * still runs on main, release and every pull request (.github/workflows/ci.yml).
 *
 *   node tools/fast-set.mjs          run it
 *   node tools/fast-set.mjs --list   print what it would run
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => JSON.parse(readFileSync(path.join(ROOT, file), "utf8"));
const set = read("tools/fast-set.json");
const scripts = read("package.json").scripts;
const units = Object.keys(scripts)
  .filter((name) => name.endsWith(":unit"))
  .sort();
const guards = [...new Set(read("tools/guard-proofs.json").map((proof) => proof.guard))].filter(
  (name) => !set.guardsNeedingBuild.includes(name)
);
const plan = [...new Set([...set.checks, ...units, ...guards, ...set.security])];

const missing = plan.filter((name) => !scripts[name]);
if (missing.length) {
  console.error(`not a package script: ${missing.join(", ")}`);
  process.exit(2);
}
if (process.argv.includes("--list")) {
  console.log(plan.join("\n"));
  process.exit(0);
}

const failed = [];
const started = Date.now();
for (const name of plan) {
  const at = Date.now();
  const run = spawnSync("pnpm", ["-s", name], { cwd: ROOT, encoding: "utf8", timeout: 600_000 });
  const seconds = ((Date.now() - at) / 1000).toFixed(1);
  if (run.status === 0) {
    console.log(`ok   ${name} (${seconds}s)`);
    continue;
  }
  failed.push(name);
  console.log(`FAIL ${name} (${seconds}s)\n${`${run.stdout}\n${run.stderr}`.trim().slice(-2000)}`);
}
const minutes = ((Date.now() - started) / 60_000).toFixed(1);
console.log(JSON.stringify({ suite: "fast-set", ran: plan.length, minutes, failed }));
if (failed.length) process.exit(1);
