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
import ts from "typescript";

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

// ق-575: and the deploy sends the Worker every one of them the owner may set. A name is sent as a
// secret, or written in wrangler.jsonc, or given on the command line — or it is here, with why not.
const NOT_SENT = {
  "tests only: ignored where NODE_ENV is production": [
    "CODIQ_PUSH_TEST_HOST",
    "CODIQ_WEBHOOK_TEST_HOST",
    "CODIQ_META_TEST_URL",
    "CODIQ_CF_API_BASE",
  ],
  "the owner opens the market by a press (ق-564), and staging's data opens it there": [
    "CODIQ_MARKET_OPEN",
  ],
  "the owner's account is made by owner:create, not by registering": [
    "CODIQ_ALLOW_OWNER_REGISTRATION",
  ],
  "the demo is not deployed from here": ["CODIQ_DEMO_MODE"],
  "each takes a protection off": [
    "CODIQ_DATABASE_PLAINTEXT_OK",
    "CODIQ_ENFORCE_HTTPS",
    "CODIQ_COOKIE_SECURE",
  ],
  "here mail goes by the two HTTPS senders": [
    "CODIQ_SMTP_HOST",
    "CODIQ_SMTP_PORT",
    "CODIQ_SMTP_SECURE",
    "CODIQ_SMTP_USER",
    "CODIQ_SMTP_PASS",
    "CODIQ_SMTP_FROM",
    "CODIQ_SMTP_FAMILY",
  ],
  "the assistant is off until the owner decides on it": [
    "ANTHROPIC_API_KEY",
    "CODIQ_ASSISTANT_MODEL",
    "CODIQ_ASSISTANT_SHARE",
  ],
  "each job's turn is written in jobs/list.ts": [...passed].filter((name) =>
    name.endsWith("_INTERVAL_MS")
  ),
  "the default in the code is the one meant here": [
    "PRODUCT_S3_REGION",
    "PRODUCT_S3_FORCE_PATH_STYLE",
    "CODIQ_S3_REQUEST_TIMEOUT_MS",
    "CODIQ_NOTIFICATIONS_WORKER",
    "CODIQ_LOG_LEVEL",
    "CODIQ_SEARCH_ENGINE",
    "CODIQ_SHUTDOWN_GRACE_MS",
    "CODIQ_PULSE_KEEP_MS",
  ],
};
const deploy = readFileSync(".github/workflows/deploy.yml", "utf8");
const step = deploy.slice(
  deploy.indexOf("Deploy to Cloudflare, secrets with"),
  deploy.indexOf("Smoke test")
);
const named = new Set(
  [...step.matchAll(/^ {10}([A-Z0-9_]+): \$\{\{ (?:secrets|env)\./gm)].map((m) => m[1])
);
const command = step.slice(step.indexOf("' CODIQ_POSTGRES_URL") + 1, step.indexOf("trap "));
const sent = new Set(command.match(/[A-Z][A-Z0-9_]{3,}/g));
const WRANGLER = "deploy/cloudflare/wrangler.jsonc";
const { config } = ts.parseConfigFileTextToJson(WRANGLER, readFileSync(WRANGLER, "utf8"));
const written = new Set(Object.values(config.env).flatMap((copy) => Object.keys(copy.vars)));
const onCommand = new Set([...step.matchAll(/--var "([A-Z_]+):/g)].map((match) => match[1]));
const excepted = Object.values(NOT_SENT).flat();
// The deploy's own keys to Cloudflare stay with it, and CODIQ_ALERT_EMAIL is the Worker's (ق-527).
const DEPLOYS_OWN = ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"];

assert.deepEqual(
  [...named].filter((name) => !DEPLOYS_OWN.includes(name)).sort(),
  [...sent].sort(),
  "every secret the step names is sent, and every one it sends is named"
);
assert.deepEqual(
  [...sent].filter((name) => !passed.has(name)),
  ["CODIQ_ALERT_EMAIL"],
  "a secret sent is one the server takes"
);
const from = (name) => [sent, written, onCommand, new Set(excepted)].filter((set) => set.has(name));
const reached = [...passed].map((name) => [name, from(name).length]);
assert.deepEqual(
  reached.filter(([, places]) => places === 0).map(([name]) => name),
  [],
  "taken by the server and never sent: send it from deploy.yml, or write above why not"
);
assert.deepEqual(
  reached.filter(([, places]) => places > 1).map(([name]) => name),
  [],
  "one place gives each setting"
);
assert.deepEqual(
  excepted.filter((name) => !passed.has(name)),
  [],
  "an exception that is gone"
);

// …and the owner finds each by its name in the table he fills from.
const guide = readFileSync("docs/DEPLOY_NEON_CLOUDFLARE.md", "utf8");
const table = guide.split("\n").filter((line) => /^\| (?:Secret|Variable)/.test(line));
const listed = new Set(
  table.flatMap((line) => line.split("|")[2].match(/[A-Z][A-Z0-9_]{3,}/g) ?? [])
);
const secrets = new Set([...deploy.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((match) => match[1]));
assert.deepEqual([...secrets].filter((name) => !listed.has(name)).sort(), [], "not in the table");
// ق-260: one sender's address, written one way.
assert.match(
  table.find((line) => line.includes("CODIQ_MAIL_FROM")),
  /noreply@codiqos\.com/
);

console.log(
  JSON.stringify({
    suite: "cloudflare-passthrough",
    status: "passed",
    read: read.size,
    sent: sent.size,
  })
);
