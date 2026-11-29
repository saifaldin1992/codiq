/**
 * Review batch 12 — every test file in the repository is run by CI.
 *
 * Found in batch 12: `pc1.platform-contact.integration.mjs` had a `pc1:test` script and no CI
 * step, so the only proof that a platform-staff supervisor holding all nine permission codes
 * cannot repoint the platform's published support number (and that the owner's password
 * survives an email change) ran on no push. An earlier audit had named it
 * (`AUDIT_FINDINGS_PHASES_11-20.md`); nothing stopped the next one.
 *
 * The test: every `phase1-backend/tests/*.mjs` is named by a CI step, or by a package script
 * a CI step runs (followed through `pnpm x` chains), or imported by a test that is. A file run
 * on purpose by hand only says so in `BY_HAND` with why.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const scripts = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).scripts;
const ci = fs.readFileSync(path.join(ROOT, ".github", "workflows", "ci.yml"), "utf8");

/** Files that are run by hand, and why. */
const BY_HAND = new Map([
  [
    "perf-index-evidence.mjs",
    "produces the plans `keyset-index.guard` reads; run when an index changes (pnpm perf:evidence)",
  ],
  // These three reach real infrastructure with real secrets; CI holds neither, on purpose.
  ["neon-connection.test.ts", "connects to the production Neon database with its secrets"],
  [
    "development-database-connection.test.ts",
    "connects to the approved development database with its URL",
  ],
  ["product-image-storage.secret.test.ts", "authenticates to the real product image bucket"],
]);

const PNPM = /pnpm (?:run |-s )?([\w:.-]+)/g;
const reached = new Set();
const pending = [...ci.matchAll(PNPM)].map((match) => match[1]);
while (pending.length) {
  const name = pending.pop();
  if (reached.has(name) || !scripts[name]) continue;
  reached.add(name);
  for (const match of scripts[name].matchAll(PNPM)) pending.push(match[1]);
}
const run = ci + [...reached].map((name) => scripts[name]).join("\n");

// Every test the repository holds: the .mjs suites and guards, the .ts suites, the vitest files.
const files = fs.readdirSync(HERE).filter((name) => /\.(mjs|ts)$/.test(name));
// A name counts only as itself: `surface.guard.mjs` must not be found inside
// `owner-surface.guard.mjs`, nor `config.integration.mjs` inside `storefront-config…`.
const BOUNDARY = new Set(["", " ", "\t", "\n", "/", '"', "'", "`"]);
const named = (text, name) => {
  for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1))
    if (BOUNDARY.has(text.charAt(at - 1))) return true;
  return false;
};
const ran = new Set(files.filter((name) => named(run, name)));
// a file imported by a test that runs, runs with it
for (let grew = true; grew; ) {
  grew = false;
  for (const name of files) {
    if (ran.has(name)) continue;
    // an import, not a mention in a comment
    const quoted = [`"./${name}"`, `'./${name}'`];
    const importer = [...ran].find((other) =>
      fs
        .readFileSync(path.join(HERE, other), "utf8")
        .split("\n")
        .some(
          (line) =>
            /^\s*(import|} from|.*await import\()/.test(line) &&
            quoted.some((q) => line.includes(q))
        )
    );
    if (importer) {
      ran.add(name);
      grew = true;
    }
  }
}

const unrun = files.filter((name) => !ran.has(name) && !BY_HAND.has(name));
assert.deepEqual(unrun, [], `Test files CI never runs:\n  ${unrun.join("\n  ")}`);
const stale = [...BY_HAND.keys()].filter((name) => !files.includes(name) || ran.has(name));
assert.deepEqual(stale, [], `BY_HAND names a file that is gone or now runs in CI: ${stale}`);

console.log(JSON.stringify({ suite: "ci-wiring", status: "passed", files: files.length }));
