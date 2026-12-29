/**
 * ق-155، ق-571 — a database address, as Neon gives it, in every shape it may arrive in.
 *
 * `prisma migrate deploy` holds a SESSION-level advisory lock so that two deploys never migrate at
 * once. Neon's pooler hands each transaction whatever connection is free: the lock is taken on one
 * and sought on another, the migration waits for itself, and it fails one deploy in some, which is
 * how such an address survives review. So a migration's address is made direct here, whatever the
 * variable is called; the server's is refused unless it goes through the pooler; and both are given
 * the settings the owner is not asked to write.
 *
 * Run: pnpm db:url:test
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  databaseIdentity,
  directDatabaseUrl,
  isPooled,
  resolveCodiqDatabaseUrl,
  resolveCodiqMigrationDatabaseUrl,
} from "../src/db/database-url.ts";

const REST = "c-2.eu-central-1.aws.neon.tech/neondb";
const ASKS = "?sslmode=require&channel_binding=require";
const DIRECT = `postgresql://neondb_owner:s%40cret@ep-calm-river-a1b2c3d4.${REST}${ASKS}`;
const POOLED = `postgresql://neondb_owner:s%40cret@ep-calm-river-a1b2c3d4-pooler.${REST}${ASKS}`;
const LOCAL = "postgresql://postgres:postgres@localhost:5432/codiq_ci_test?schema=public";
const OTHER = "postgresql://u:p@db-pooler.internal.example.com:5432/app?sslmode=require";
const settings = (url) => Object.fromEntries(new URL(url).searchParams);
const asCopied = { sslmode: "require", channel_binding: "require" };

// 1. which of the two it is, by the host's first part alone
assert.equal(isPooled(POOLED), true);
for (const address of [DIRECT, LOCAL, OTHER, "not a url at all"])
  assert.equal(isPooled(address), false, address);

// 2. the direct address: five letters fewer, and nothing else touched
assert.equal(directDatabaseUrl(POOLED), DIRECT, "the pooled one becomes the direct one");
assert.equal(
  directDatabaseUrl(`${POOLED}&pgbouncer=true`),
  DIRECT,
  "what is said to the pooler is not said to the database"
);
for (const address of [DIRECT, LOCAL, OTHER, "not a url at all"])
  assert.equal(directDatabaseUrl(address), address, `kept letter by letter: ${address}`);

// 3. a migration reaches the direct one, whichever variable held the pooled one
for (const [what, environment] of [
  ["the dedicated variable holds the direct one", { CODIQ_POSTGRES_URL_UNPOOLED: DIRECT }],
  ["the dedicated variable holds the pooled one", { CODIQ_POSTGRES_URL_UNPOOLED: POOLED }],
  ["there is only the server's address", { CODIQ_POSTGRES_URL: POOLED }],
  ["there is only DATABASE_URL", { DATABASE_URL: POOLED }],
]) {
  const url = resolveCodiqMigrationDatabaseUrl(environment);
  assert.equal(url.split("?")[0], DIRECT.split("?")[0], what);
  assert.deepEqual(settings(url), { ...asCopied, connect_timeout: "15" }, `${what}: it waits`);
}

// 4. the server's: through the pooler, and it waits for a database that slept
const server = resolveCodiqDatabaseUrl({ CODIQ_POSTGRES_URL: POOLED });
assert.equal(server.split("?")[0], POOLED.split("?")[0], "the address itself is as copied");
assert.deepEqual(settings(server), {
  ...asCopied,
  connect_timeout: "15",
  pgbouncer: "true",
  connection_limit: "10",
  pool_timeout: "20",
  max_idle_connection_lifetime: "240",
});
const chosen = settings(
  resolveCodiqDatabaseUrl({ CODIQ_POSTGRES_URL: `${POOLED}&connection_limit=3&connect_timeout=30` })
);
assert.equal(chosen.connection_limit, "3", "what the address states is kept");
assert.equal(chosen.connect_timeout, "30");
for (const address of [LOCAL, OTHER])
  assert.equal(
    resolveCodiqDatabaseUrl({ CODIQ_POSTGRES_URL: address }),
    address,
    "only Neon's address is completed"
  );
assert.throws(() => resolveCodiqDatabaseUrl({}), /CODIQ_POSTGRES_URL/);
assert.throws(
  () => resolveCodiqDatabaseUrl({ CODIQ_POSTGRES_URL: "mysql://u:p@h/db" }),
  /standard PostgreSQL/
);

// 5. two addresses, one database; another host or another name is another database
assert.equal(databaseIdentity(POOLED), databaseIdentity(DIRECT));
assert.equal(databaseIdentity(server), databaseIdentity(DIRECT), "settings do not change it");
assert.notEqual(databaseIdentity(DIRECT.replace("calm", "warm")), databaseIdentity(DIRECT));
assert.notEqual(
  databaseIdentity(DIRECT.replace("tech/neondb", "tech/other")),
  databaseIdentity(DIRECT)
);

// 6. the deploy's own commands, as the workflow runs them
const run = (script, env) => {
  const { PATH, HOME } = process.env;
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["--import", "tsx", `phase1-backend/scripts/${script}.ts`],
    { env: { PATH, HOME, ...env }, encoding: "utf8" }
  );
  return { status, stdout, stderr };
};
const PASSWORD = "Wqz8-rT5!mNb2/xK";
const addressFor = (url, password = PASSWORD) =>
  run("server-database-url", { CODIQ_POSTGRES_URL: url, CODIQ_APP_DB_PASSWORD: password });

const given = addressFor(POOLED);
assert.equal(given.status, 0, given.stderr);
const built = new URL(given.stdout);
assert.equal(built.username, "codiq_app", "Neon's role is its name and nothing after it");
assert.equal(decodeURIComponent(built.password), PASSWORD);
assert.equal(built.hostname, new URL(POOLED).hostname);
assert.deepEqual(settings(given.stdout), settings(server), "with every setting the server needs");

const HOSTS = /ep-calm-river|neon\.tech/;
for (const [what, url] of [
  ["Neon's direct address", DIRECT],
  ["another provider's pooler", "postgresql://a.b:c@aws-0-eu.pooler.example.com:6543/postgres"],
  ["a server on the network", OTHER],
]) {
  const refused = addressFor(url);
  assert.equal(refused.status, 1, `${what} is refused`);
  assert.match(refused.stderr, /CODIQ_DB_URL_POOLED/, `${what}: which secret to correct`);
  assert.match(refused.stderr, /-pooler/, `${what}: and how`);
  assert.equal(refused.stdout, "", "nothing is given to the deploy");
  assert.doesNotMatch(refused.stderr, HOSTS, "the log is public: no host in it");
}
const unsigned = addressFor(POOLED, "");
assert.equal(unsigned.status, 1);
assert.match(unsigned.stderr, /CODIQ_APP_DB_PASSWORD/);
assert.equal(addressFor(LOCAL).status, 0, "a database on this machine has no pooler");

// 7. the public log: both hosts and the passwords are hidden before anything may print them
const masks = run("mask-database-names", {
  GITHUB_ACTIONS: "true",
  CODIQ_DB_URL_DIRECT: DIRECT,
  CODIQ_DB_URL_POOLED: POOLED,
});
assert.equal(masks.status, 0, masks.stderr);
const hidden = masks.stdout.trim().split("\n");
assert.ok(
  hidden.every((line) => line.startsWith("::add-mask::")),
  "nothing but masks is printed"
);
for (const secret of [DIRECT, POOLED].flatMap((url) => [new URL(url).hostname, "s%40cret"]))
  assert.ok(hidden.includes(`::add-mask::${secret}`), "a host or a password is not hidden");
assert.ok(hidden.includes("::add-mask::s@cret"), "nor is the password as it is typed");
assert.ok(hidden.includes("::add-mask::ep-calm-river-a1b2c3d4"), "nor the project's own name");
const oneOfThem = run("mask-database-names", {
  GITHUB_ACTIONS: "true",
  CODIQ_DB_URL_DIRECT: DIRECT,
});
assert.ok(
  oneOfThem.stdout.includes(new URL(POOLED).hostname),
  "either address hides the other's host"
);
const terminal = run("mask-database-names", { CODIQ_DB_URL_DIRECT: DIRECT });
assert.equal(terminal.stdout, "", "outside GitHub a mask is only the secret said aloud");

// A test never writes to the server's database, named by either of its two hosts.
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
for (const host of ["ep-one", "ep-one-pooler"])
  for (const server of ["ep-one", "ep-one-pooler"])
    assert.throws(
      () =>
        assertSafeTestDatabaseUrl(
          ...[host, server].map((name) => `postgresql://u:p@${name}.x.aws.neon.tech/shop_test`)
        ),
      /matches the configured production host/
    );

console.log(JSON.stringify({ suite: "database-url", status: "passed" }));
