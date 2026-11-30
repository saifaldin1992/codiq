/**
 * ق-254 / ADR-007 — store data is reached through the tenant router, or at least no MORE of it
 * bypasses the router than today.
 *
 * Phase A built `dbForStore` / `dbForStoreWrite` (src/db/tenant-router.ts) and placed every store
 * in the shared cell. The ~850 existing calls still go straight to the one `prisma` client; moving
 * them over is phase B, gradual. Meanwhile this ratchet keeps the debt from growing: for every
 * file, the number of direct `prisma.<model>` calls on a STORE-SCOPED model (a model with a
 * `storeId` column, read from the schema) may only fall. Calls on the control plane's own tables
 * (identities, plans, the market, the registry) are not counted — they live in the platform's
 * database by design.
 *
 *   node phase1-backend/tests/tenant-routing.guard.mjs           check
 *   node phase1-backend/tests/tenant-routing.guard.mjs --write   lower the baseline (never raises)
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASELINE = "tools/tenant-routing-baseline.json";
const schema = readFileSync("prisma/schema.prisma", "utf8");
const scoped = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)]
  // the registry of where stores live is the control plane's own table, not store data
  .filter((match) => /^\s+storeId\s+String/m.test(match[2]) && match[1] !== "StorePlacement")
  .map((match) => match[1][0].toLowerCase() + match[1].slice(1));
assert.ok(scoped.length > 40, `the schema scan found the store-scoped models (${scoped.length})`);
const SCOPED = new Set(scoped);
/** `prisma.<model>.` where the model is store data — read by walking the text, not a built regex. */
const directCalls = (source) => {
  const parts = source.split("prisma.");
  // parts[i] follows the i-th «prisma.»; the text before it is parts[i - 1] — for the first one
  // too (ق-256: it used to be taken as empty, so `this.prisma.order` was counted).
  return parts.slice(1).filter((rest, index) => {
    const model = /^[a-zA-Z]+(?=\.)/.exec(rest)?.[0];
    return model && SCOPED.has(model) && !/[\w$.]$/.test(parts[index]);
  }).length;
};
// the counter itself: a member named prisma is not the client, at the start of a file or not
assert.equal(
  directCalls("this.prisma.storeOrder.x; prisma.storeOrder.y"),
  1,
  "this.prisma.storeOrder is not counted"
);
assert.equal(directCalls("x.prisma.storeOrder.z"), 0, "…nor when it comes first");

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith(".ts") ? [path] : [];
  });
const counts = {};
for (const file of walk("phase1-backend/src")) {
  if (file.endsWith("db/tenant-router.ts")) continue;
  const n = directCalls(readFileSync(file, "utf8"));
  if (n) counts[file] = n;
}

const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")) : {};
const grew = Object.entries(counts)
  .filter(([file, n]) => n > (baseline[file] ?? 0))
  .map(([file, n]) => `${file}: ${n} direct store-data calls (was ${baseline[file] ?? 0})`);

if (process.argv.includes("--write")) {
  const lowered = Object.fromEntries(
    Object.entries(baseline)
      .map(([file, n]) => [file, Math.min(n, counts[file] ?? 0)])
      .filter(([, n]) => n > 0)
  );
  const seed = Object.keys(baseline).length ? lowered : counts;
  writeFileSync(BASELINE, `${JSON.stringify(seed, null, 1)}\n`);
  console.log(JSON.stringify({ suite: "tenant-routing", written: BASELINE }));
  process.exit(0);
}
assert.deepEqual(
  grew,
  [],
  "store data bypasses the tenant router in more places than before — use dbForStore / dbForStoreWrite (src/db/tenant-router.ts)"
);
const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
console.log(
  JSON.stringify({
    suite: "tenant-routing",
    status: "passed",
    directCalls: total,
    files: Object.keys(counts).length,
  })
);
