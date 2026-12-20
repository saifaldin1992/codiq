/**
 * ق-359 — do the tests still notice when a money, stock or isolation rule breaks?
 *
 * Each entry in tools/mutants.json plants ONE realistic mistake (`>=` becomes `>`, a store filter
 * disappears, a limit grows a thousandfold) and runs the suites that guard that rule. At least
 * one of them must fail. The line is always restored, whatever happens. A mutant that every suite
 * lets through is a rule nobody is watching: the run fails and names it.
 *
 * Run weekly by .github/workflows/mutation.yml (too slow for every push), or by hand:
 *   node tools/mutation-check.mjs                 every mutant
 *   node tools/mutation-check.mjs coupon-total    only the ones named
 *   node tools/mutation-check.mjs --anchors       every planted line still exists, once (fast;
 *                                                 on every push, so a refactor re-aims a mutant
 *                                                 the day it moves the code, not a week later)
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mutants = JSON.parse(readFileSync(path.join(ROOT, "tools", "mutants.json"), "utf8"));
if (process.argv[2] === "--anchors") {
  const stale = mutants.filter(
    (m) => readFileSync(path.join(ROOT, m.file), "utf8").split(m.find).length - 1 !== 1
  );
  for (const m of stale) console.error(`${m.id}: \`${m.find}\` is no longer once in ${m.file}`);
  console.log(
    JSON.stringify({ suite: "mutation-anchors", mutants: mutants.length, stale: stale.length })
  );
  process.exit(stale.length ? 1 : 0);
}
const only = process.argv.slice(2);
const chosen = only.length ? mutants.filter((m) => only.includes(m.id)) : mutants;
if (only.length && chosen.length !== only.length) {
  console.error(`unknown mutant: ${only.filter((id) => !mutants.some((m) => m.id === id))}`);
  process.exit(2);
}

const results = [];
for (const mutant of chosen) {
  const file = path.join(ROOT, mutant.file);
  const source = readFileSync(file, "utf8");
  const hits = source.split(mutant.find).length - 1;
  if (hits !== 1) {
    // The code moved on: the mutant must be re-aimed, not silently skipped.
    results.push({
      id: mutant.id,
      outcome: "stale",
      detail: `found ${hits} times in ${mutant.file}`,
    });
    continue;
  }
  writeFileSync(file, source.replace(mutant.find, mutant.replace));
  let caughtBy = null;
  try {
    for (const suite of mutant.suites) {
      const run = spawnSync("pnpm", ["-s", suite], {
        cwd: ROOT,
        encoding: "utf8",
        timeout: 900_000,
      });
      if (run.status !== 0) {
        caughtBy = suite;
        break;
      }
    }
  } finally {
    writeFileSync(file, source);
  }
  results.push({ id: mutant.id, outcome: caughtBy ? "caught" : "survived", detail: caughtBy });
  console.log(`${mutant.id}: ${caughtBy ? `caught by ${caughtBy}` : `SURVIVED — ${mutant.why}`}`);
}

const failed = results.filter((r) => r.outcome !== "caught");
console.log(JSON.stringify({ suite: "mutation-check", total: results.length, failed }));
if (failed.length) process.exit(1);
