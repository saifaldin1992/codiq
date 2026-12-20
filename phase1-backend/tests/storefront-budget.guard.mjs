/**
 * Guard — storefront first-load budget (ق-339).
 *
 * A shopper opening a store page downloads the entry (held by perf-budget)
 * plus every chunk the StorefrontWrapper chunk imports statically. Measured
 * on a phone at ×4 CPU, that second wave decided the store page's LCP
 * (ق-338). Account, checkout and cart pages are reached by a click, so they
 * load on demand; this guard keeps them from sliding back into the first
 * wave through a plain import.
 *
 * Reads dist/.vite/manifest.json (written by the build). Counts gzip bytes of
 * the StorefrontWrapper chunk and its static import closure, minus whatever
 * the entry already brought.
 */
import { readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const manifestPath = join(root, "dist", ".vite", "manifest.json");
const publicDir = join(root, "dist", "public");
const budget = JSON.parse(readFileSync(join(here, "perf-budget.json"), "utf8"));

const fail = (message) => {
  console.error(`storefront budget FAILED — ${message}`);
  process.exit(1);
};

if (!existsSync(manifestPath)) fail(`${manifestPath} not found — run \`pnpm build\` first`);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

const closure = (key, into) => {
  if (into.has(key) || !manifest[key]) return into;
  into.add(key);
  for (const next of manifest[key].imports ?? []) closure(next, into);
  return into;
};

const entryKeys = Object.keys(manifest).filter((k) => manifest[k].isEntry);
const fromEntry = new Set();
for (const key of entryKeys) closure(key, fromEntry);

const storefrontKey = Object.keys(manifest).find((k) => /StorefrontWrapper/.test(k));
if (!storefrontKey) fail("no StorefrontWrapper chunk in the manifest — the layout changed");

const extra = [...closure(storefrontKey, new Set())].filter((k) => !fromEntry.has(k));
const bytes = extra.reduce(
  (sum, k) => sum + gzipSync(readFileSync(join(publicDir, manifest[k].file))).length,
  0
);
const max = budget.storefrontFirstLoadGzipMax;
const report = `storefront first load gzip: ${bytes.toLocaleString()} B (budget ${max.toLocaleString()} B) over ${extra.length} chunks`;
if (bytes > max) {
  fail(
    `${report}\nA page that a click reaches was probably imported plainly in StorefrontWrapper.tsx; load it with lazy().`
  );
}
console.log(`storefront budget OK — ${report}`);
