/**
 * ق-571 — what a deploy does to the database, done here first.
 *
 * The steps are taken from `deploy.yml` itself and run as it writes them, with the settings it
 * gives each and no other, on a database shaped like Neon's: owned by a role that is not a
 * superuser, with PgBouncer in Neon's mode in front of it.
 *
 *   1. the four steps pass, in the workflow's order, before anything is put live;
 *   2. the server's work through the pooler is its own: many at once, none reads another's;
 *   3. the last step stops the deploy when the role may change a table or a record, when a time
 *      limit does not arrive, when it is the owner's, or on a database that was not migrated;
 *   4. a database that slept is waited for, and a connection that sat idle is not used again;
 *   5. a password Neon refuses is said in words.
 *
 * Run: pnpm deploy:database (needs PgBouncer: apt-get install pgbouncer)
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { parse } from "yaml";
import { startPooler, startWire } from "./helpers/pooler.mjs";
import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.ts";
import { withConnectionSettings } from "../src/db/database-url.ts";
import { roleRefusal } from "../scripts/apply-app-role.ts";

const adminUrl = new URL(assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL));
adminUrl.search = "";
const appPassword = process.env.CODIQ_APP_DB_PASSWORD ?? randomBytes(24).toString("base64url");
const ownerPassword = randomBytes(24).toString("base64url");
const DATABASE = `codiq_deploy_${process.pid}_test`;
const OWNER = `codiq_deploy_owner_${process.pid}`;
const POOLER_PORT = 6441;
const summary = {};

const at = (database, user, password, port = adminUrl.port || 5432) => {
  const host = port === POOLER_PORT ? "127.0.0.1" : adminUrl.hostname;
  return `postgresql://${user}:${encodeURIComponent(password)}@${host}:${port}/${database}?sslmode=disable`;
};
async function asAdmin(database, ...statements) {
  const url = new URL(adminUrl);
  url.pathname = `/${database}`;
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    for (const sql of statements) await client.query(sql);
  } finally {
    await client.end();
  }
}
const home = decodeURIComponent(adminUrl.pathname.slice(1));

// ---------------------------------------------------------------------------- the workflow's steps

const SECRETS = {
  CODIQ_DB_URL_DIRECT: at(DATABASE, OWNER, ownerPassword),
  CODIQ_DB_URL_POOLED: `${at(DATABASE, OWNER, ownerPassword, POOLER_PORT)}&pgbouncer=true`,
  CODIQ_APP_DB_PASSWORD: appPassword,
  CODIQ_ENCRYPTION_KEY: "deploy-rehearsal-encryption-key-0123456789abcdef",
  CODIQ_ENCRYPTION_KEY_PREVIOUS: "",
  SESSION_JWT_SECRET: "deploy-rehearsal-session-secret-0123456789abcdef",
};
const steps = parse(readFileSync(".github/workflows/deploy.yml", "utf8")).jobs.deploy.steps;
const place = (command) => steps.findIndex((step) => step.run?.includes(command));
const ORDER = [
  "pnpm -s deploy:mask",
  "pnpm -s deploy:database-url",
  "pnpm phase1:db:migrate",
  "pnpm -s deploy:check-role",
].map(place);
const live = place("wrangler deploy");
assert.ok(!ORDER.includes(-1) && live > 0, "the workflow holds each step");
assert.deepEqual(
  [...ORDER, live],
  [...ORDER, live].sort((a, b) => a - b),
  "hidden, addressed, migrated, tried; only then live"
);

const kept = {};
/** One step, as the runner starts it: its own settings, and what the steps before it kept. */
function runStep(step, more = {}) {
  const folder = mkdtempSync(path.join(tmpdir(), "codiq-step-"));
  const file = path.join(folder, "env");
  writeFileSync(file, "");
  const env = Object.fromEntries(
    Object.entries(step.env ?? {}).map(([name, value]) => [
      name,
      String(value).replace(/\$\{\{ (secrets|env)\.(\w+) \}\}/g, (_, from, key) => {
        const known = from === "secrets" ? SECRETS : kept;
        assert.ok(key in known, `«${step.name}» reads ${from}.${key}`);
        return known[key];
      }),
    ])
  );
  const { PATH, HOME } = process.env;
  const run = spawnSync("bash", ["-e", "-o", "pipefail", "-c", step.run], {
    env: { PATH, HOME, GITHUB_ACTIONS: "true", GITHUB_ENV: file, ...env, ...more },
    encoding: "utf8",
  });
  for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean))
    kept[line.slice(0, line.indexOf("="))] = line.slice(line.indexOf("=") + 1);
  rmSync(folder, { recursive: true, force: true });
  return { status: run.status, said: run.stdout + run.stderr };
}
const check = steps[ORDER[3]];

async function theDeploy() {
  for (const index of ORDER) {
    const { status, said } = runStep(steps[index]);
    assert.equal(status, 0, `«${steps[index].name}»: ${said.slice(-3000)}`);
  }
  assert.equal(new URL(kept.SERVER_DATABASE_URL).username, "codiq_app");
  summary.steps = ORDER.map((index) => steps[index].name);
}

// -------------------------------------------------------------------------- the server's own work

async function manyAtOnce() {
  const servers = [1, 2].map(
    () => new PrismaClient({ datasourceUrl: withConnectionSettings(kept.SERVER_DATABASE_URL, true) })
  );
  const asked = Array.from({ length: 60 }, (_, n) =>
    servers[n % 2].$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('codiq.probe', ${String(n)}, true)`;
      const rows = await tx.plan.findMany({ where: { code: { not: `none-${n}` } }, take: 1 });
      const [{ mine }] = await tx.$queryRaw`SELECT current_setting('codiq.probe') AS mine`;
      return [Number(mine), rows.length];
    })
  );
  assert.deepEqual(
    await Promise.all(asked),
    asked.map((_, n) => [n, 1]),
    "each transaction keeps one connection to its end"
  );
  const [{ left }] = await servers[0].$queryRaw`SELECT current_setting('codiq.probe', true) AS left`;
  assert.ok(!left, "and leaves nothing on it");
  await Promise.all(servers.map((server) => server.$disconnect()));
  summary.atOnce = asked.length;
}

// ------------------------------------------------------------------------------ what stops a deploy

async function refusals() {
  const cases = [
    [
      "a record it may change",
      "GRANT UPDATE ON ledger_entries TO codiq_app",
      "REVOKE UPDATE ON ledger_entries FROM codiq_app",
      /يغيّر السجلّ ledger_entries/,
    ],
    [
      "a record it may erase",
      "GRANT DELETE ON settlements TO codiq_app",
      "REVOKE DELETE ON settlements FROM codiq_app",
      /يحذف من السجلّ settlements/,
    ],
    [
      "a schema it may change",
      "GRANT CREATE ON SCHEMA public TO codiq_app",
      "REVOKE CREATE ON SCHEMA public FROM codiq_app",
      /ينشئ جدولاً/,
    ],
    [
      "a limit that does not arrive",
      `ALTER ROLE codiq_app IN DATABASE ${DATABASE} SET statement_timeout = 0`,
      `ALTER ROLE codiq_app IN DATABASE ${DATABASE} RESET statement_timeout`,
      /statement_timeout/,
    ],
    [
      "a database that was not migrated",
      "ALTER TABLE _prisma_migrations RENAME COLUMN finished_at TO started_too",
      "ALTER TABLE _prisma_migrations RENAME COLUMN started_too TO finished_at",
      /تعذّر فحص حساب الخادم/,
    ],
    [
      "the other copy's database",
      "UPDATE _prisma_migrations SET finished_at = NULL",
      "UPDATE _prisma_migrations SET finished_at = started_at",
      /قاعدة واحدة/,
    ],
  ];
  // What a connection was told when it opened it keeps: each case is asked on new ones.
  const newConnections = `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
     WHERE datname = '${DATABASE}' AND usename = 'codiq_app'`;
  for (const [what, wrong, right, says] of cases) {
    await asAdmin(DATABASE, wrong, newConnections);
    const { status, said } = runStep(check);
    await asAdmin(DATABASE, right, newConnections);
    assert.equal(status, 1, `${what} stops the deploy: ${said}`);
    assert.match(said, says, what);
  }
  const owner = runStep(check, { CODIQ_POSTGRES_URL: SECRETS.CODIQ_DB_URL_POOLED });
  assert.equal(owner.status, 1, "the owner's address stops the deploy");
  assert.match(owner.said, /codiq_app/);
  const { status, said } = runStep(check);
  assert.equal(status, 0, `and with everything put right it passes: ${said}`);
  summary.stopsFor = [...cases.map(([what]) => what), "the owner's address"];
}

// ------------------------------------------------------------------------------ a database asleep

const WAKES_IN_MS = 7_000;
async function asleep() {
  const wire = await startWire(POOLER_PORT);
  const address = new URL(kept.SERVER_DATABASE_URL);
  address.port = String(wire.port);
  const failure = (server) => server.$queryRaw`SELECT 1`.then(() => null, String);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const bare = new PrismaClient({ datasourceUrl: address.toString(), log: [] });
  wire.sleep(WAKES_IN_MS);
  assert.match(await failure(bare), /Can't reach/, "without the settings the first one gives up");
  await bare.$disconnect();

  // The idle limit is minutes in the real address: a second here, and the rest as it is.
  address.searchParams.set("max_idle_connection_lifetime", "1");
  const server = new PrismaClient({
    datasourceUrl: withConnectionSettings(address.toString(), true),
    log: [],
  });
  assert.equal(await failure(server), null);
  await pause(1_500);
  wire.sleep(WAKES_IN_MS);
  const asked = Date.now();
  assert.equal(await failure(server), null, "the first request after it slept waits and succeeds");
  assert.ok(Date.now() - asked >= WAKES_IN_MS - 500, "it was the waking that was waited for");
  assert.equal(await failure(server), null);
  await server.$disconnect();
  wire.stop();
  summary.asleep = `waited ${WAKES_IN_MS / 1000} s`;
}

function passwordRefusals() {
  const weak = Object.assign(
    new Error(
      'Received HTTP code 400 from control plane: {"request_id":"0","error":"insecure password, try including more special characters, using uppercase letters, using numbers or using a longer password"}'
    ),
    { code: "XX000" }
  );
  assert.match(roleRefusal(weak).message, /CODIQ_APP_DB_PASSWORD.*ضعيفة/);
  assert.doesNotMatch(roleRefusal(weak).message, /request_id/);
  const another = Object.assign(new Error("permission denied to alter role"), { code: "42501" });
  assert.match(roleRefusal(another).message, /codiq_app.*احذفه/, "a role made in Neon's own page");
  const other = new Error("something else");
  assert.equal(roleRefusal(other), other, "any other refusal is said as it came");
}

const [{ exists: hadRole }] = await (async () => {
  const client = new pg.Client({ connectionString: adminUrl.toString() });
  await client.connect();
  const { rows } = await client.query(
    "SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'codiq_app') AS exists"
  );
  await client.end();
  return rows;
})();
let pooler;
try {
  await asAdmin(
    home,
    `CREATE ROLE ${OWNER} LOGIN NOSUPERUSER CREATEDB CREATEROLE PASSWORD '${ownerPassword}'`,
    // the one who makes a role may change it: here it may have been made by the suites before
    ...(hadRole ? [`GRANT codiq_app TO ${OWNER} WITH ADMIN OPTION`] : []),
    `CREATE DATABASE ${DATABASE} OWNER ${OWNER}`
  );
  // Neon lets the owner create it; a Postgres of our own keeps it for a superuser.
  await asAdmin(DATABASE, "CREATE EXTENSION IF NOT EXISTS vector");
  pooler = await startPooler({
    port: POOLER_PORT,
    postgresUrl: adminUrl.toString(),
    users: { codiq_app: appPassword, [OWNER]: ownerPassword },
  });
  await theDeploy();
  await manyAtOnce();
  await refusals();
  await asleep();
  passwordRefusals();
  console.log(JSON.stringify({ suite: "deploy-database", status: "passed", ...summary }, null, 2));
} finally {
  pooler?.stop();
  await asAdmin(
    home,
    `DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`,
    ...(hadRole ? [] : [`DROP ROLE IF EXISTS codiq_app`]),
    `DROP OWNED BY ${OWNER} CASCADE`,
    `DROP ROLE IF EXISTS ${OWNER}`
  );
}
