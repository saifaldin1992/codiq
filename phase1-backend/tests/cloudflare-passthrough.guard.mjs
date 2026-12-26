/**
 * Every setting the server reads reaches it on Cloudflare.
 *
 * The Worker hands the container ONLY the names on its PASSTHROUGH list (deploy/cloudflare/
 * src/index.ts) — deliberately, so a Worker binding never leaks into the app. But the list was
 * written once and the app kept growing: when production moved to Cloudflare (2026-11-30), 29
 * names the server reads were missing, among them the shoppers' sign-in code provider, online
 * payment, the partner app and the map tiles. Configured in Cloudflare, they would have reached
 * nothing, and the market could not have signed anyone in. This reads both sides and requires
 * the list to cover the code — except the owner's own database address (ق-402): the migrations use
 * it from the workflow, and the running server must never hold it.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith(".ts") ? [path] : [];
  });
const READ =
  /(?:process\.env|environment|env)\.((?:CODIQ|PRODUCT_S3|SESSION_JWT|SENTRY|ANTHROPIC)_[A-Z0-9_]+)/g;
const read = new Set(
  ["phase1-backend/src", "server"]
    .flatMap(walk)
    .flatMap((path) => [...readFileSync(path, "utf8").matchAll(READ)].map((match) => match[1]))
);

const worker = readFileSync("deploy/cloudflare/src/index.ts", "utf8");
const list = worker.slice(worker.indexOf("PASSTHROUGH = ["), worker.indexOf("] as const"));
const passed = new Set([...list.matchAll(/"([A-Z0-9_]+)"/g)].map((match) => match[1]));

const OWNER_ONLY = ["CODIQ_POSTGRES_URL_UNPOOLED", "CODIQ_APP_DB_PASSWORD"];
assert.deepEqual(
  OWNER_ONLY.filter((name) => passed.has(name)),
  [],
  "the owner's database address is never handed to the server"
);
const missing = [...read].filter((name) => !passed.has(name) && !OWNER_ONLY.includes(name)).sort();
assert.deepEqual(missing, [], "read by the server but never handed to it by the Worker");
assert.ok(read.size > 40, `the scan found the settings it should (${read.size})`);

// ق-527: the Worker's own setting, which the deploy must carry to it: named as a secret, and sent.
const deploy = readFileSync(".github/workflows/deploy.yml", "utf8");
assert.match(worker, /CODIQ_ALERT_EMAIL/);
assert.match(deploy, /CODIQ_ALERT_EMAIL: \$\{\{ secrets\.CODIQ_ALERT_EMAIL \}\}/);
assert.match(deploy, /' CODIQ_POSTGRES_URL[^']* CODIQ_ALERT_EMAIL /);

console.log(JSON.stringify({ suite: "cloudflare-passthrough", status: "passed", read: read.size }));
