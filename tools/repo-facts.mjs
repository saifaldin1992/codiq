/**
 * Facts about the repository that two generated documents both state — read once, here, so
 * docs/DEBUGGING.md and the module READMEs cannot disagree.
 */
import { readFileSync, readdirSync } from "node:fs";

const SRC = "phase1-backend/src";
const TESTS = "phase1-backend/tests";

/** The parts of the server (each module, each service folder, auth, notifications) → the
 * package scripts whose suites exercise them, and how one is found. */
export function testsByPart() {
  // ── the tests of each part ─────────────────────────────────────────────────────────────────
  const scripts = JSON.parse(readFileSync("package.json", "utf8")).scripts;
  const scriptOf = new Map();
  for (const [name, command] of Object.entries(scripts))
    for (const match of command.matchAll(/phase1-backend\/tests\/([\w.-]+\.(?:mjs|ts))/g))
      if (!scriptOf.has(match[1])) scriptOf.set(match[1], name);
  const PARTS = [
    ...readdirSync(`${SRC}/modules`, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => `modules/${entry.name}`),
    ...readdirSync(`${SRC}/services`, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => `services/${entry.name}`),
    "auth",
    "notifications",
  ].sort();
  const IMPORT = /(?:from|import\()\s*["'](\.\.\/src\/[^"']+)["']/g;
  const testsOf = new Map(PARTS.map((part) => [part, new Set()]));
  for (const file of readdirSync(TESTS).filter((name) => /\.(mjs|ts)$/.test(name))) {
    const script = scriptOf.get(file);
    if (!script) continue;
    const text = readFileSync(`${TESTS}/${file}`, "utf8");
    for (const match of text.matchAll(IMPORT)) {
      const target = match[1].slice("../src/".length);
      const part = PARTS.filter(
        (p) => target === p || target.startsWith(`${p}/`) || target.startsWith(`${p}.`)
      ).sort((a, b) => b.length - a.length)[0];
      if (part) testsOf.get(part).add(script);
    }
    // a module's own suites are named after it (market-cart.integration.mjs → its routes over HTTP)
    const named = /^market-([a-z]+)/.exec(file);
    if (named && testsOf.has(`modules/market-${named[1]}`))
      testsOf.get(`modules/market-${named[1]}`).add(script);
  }
  // Parts whose suites reach them over HTTP only, without importing them — named by hand.
  const OVER_HTTP = {
    "modules/market-geo": ["market:foundation", "market:map"],
    "modules/landing-orders": ["landing-orders:test"],
    "modules/manual-orders": ["manual-orders:test"],
    "modules/product-bundles": ["bundles:test"],
    "modules/store-identity": ["identity:test"],
    "modules/platform-brands": ["platform-brands:test"],
    "modules/brand-agency": ["brand-agency:test"],
    "modules/plan-switches": ["plan-switches:test"],
    "modules/platform-landing": ["platform-landing:test"],
    "services/delivery": ["delivery:test", "md1:test"],
    "services/landing": ["landing-orders:test"],
    "services/bundles": ["bundles:test", "bundle:unit"],
    "services/orders": ["phase20b3:test", "order:export"],
    "services/storage": ["image:atomic", "market:reels", "market:support"],
  };
  for (const [part, names] of Object.entries(OVER_HTTP))
    for (const name of names) {
      if (!scripts[name]) throw new Error(`OVER_HTTP names a script that is gone: ${name}`);
      testsOf.get(part).add(name);
    }

  return { PARTS, testsOf };
}
