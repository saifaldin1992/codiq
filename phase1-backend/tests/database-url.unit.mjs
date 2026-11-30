/**
 * ق-155 — migrations must reach a DIRECT connection, whatever the variable is
 * called.
 *
 * WHAT THIS EXISTS TO PREVENT, measured. On 2026-09-06 the staging service
 * failed to deploy four times inside an hour:
 *
 *   Error: P1002 — Timed out trying to acquire a postgres advisory lock
 *   (SELECT pg_advisory_lock(72707369)). Timeout: 10000ms.
 *
 * Prisma's own preceding line named the cause: it had connected to
 * `ep-red-mode-b1tc5e9d-pooler.c-5.eu-central-1.aws.neon.tech`. Staging's
 * `CODIQ_POSTGRES_URL_UNPOOLED` contained a POOLED url — a variable whose name
 * described what somebody intended rather than what it held. Production's was
 * correct, which is why the identical code deployed cleanly there for weeks.
 *
 * `migrate deploy` takes a SESSION-level advisory lock so two deploys cannot
 * migrate at once. A transaction pooler hands each statement to whatever
 * backend is free, so the lock is taken on one connection and sought on
 * another. The migration blocks on itself. And it is INTERMITTENT — a quiet
 * pooler often reuses one backend and the deploy passes — which is precisely
 * how the misconfiguration survived every review it ever had.
 *
 * 2026-11-30 (ق-252): production left Neon for Supabase, so the correction is Supabase's — its
 * pooler host serves transaction mode on 6543 and session mode (which holds the lock) on 5432.
 *
 * Run: pnpm db:url:test
 */
import assert from "node:assert/strict";
import {
  databaseHost,
  resolveCodiqMigrationDatabaseUrl,
  withoutTransactionPooler,
} from "../src/db/database-url.ts";

const HOST = "aws-0-eu-central-1.pooler.supabase.com";
const POOLED = `postgresql://postgres.ref:secret@${HOST}:6543/postgres?pgbouncer=true&sslmode=require`;
const DIRECT = `postgresql://postgres.ref:secret@${HOST}:5432/postgres?sslmode=require`;

// 1. The rewrite itself: the port, and the pgbouncer flag, nothing else.
const corrected = withoutTransactionPooler(POOLED);
assert.equal(corrected, DIRECT, "transaction mode (6543) becomes session mode (5432)");
assert.equal(
  databaseHost(corrected),
  `${HOST}:5432`,
  "the host is kept; the log line shows the port"
);
assert.notEqual(databaseHost(POOLED), databaseHost(corrected), "so the migrate log says it moved");
assert.ok(corrected.includes("postgres.ref:secret@"), "credentials survive untouched");
assert.ok(corrected.includes("sslmode=require"), "other query parameters survive untouched");

// 2. An already-direct url is returned unchanged. A rewrite that fires on the
//    correct case is a rewrite that will eventually corrupt one.
assert.equal(withoutTransactionPooler(DIRECT), DIRECT, "a direct url passes through identically");

// 3. Nothing outside Supabase's pooler is touched — guessing at another vendor's hostname breaks
//    it; a database of our own on 6543 is not a pooler.
const OTHER = "postgresql://u:p@db.internal.example.com:5432/app";
assert.equal(withoutTransactionPooler(OTHER), OTHER, "another host is left alone");
const OWN_PORT = "postgresql://u:p@db.internal.example.com:6543/app";
assert.equal(withoutTransactionPooler(OWN_PORT), OWN_PORT, "port 6543 elsewhere is left alone");
const LOCAL = "postgresql://postgres:postgres@localhost:5432/codiq_ci_test?schema=public";
assert.equal(
  withoutTransactionPooler(LOCAL),
  LOCAL,
  "localhost is left alone — this runs in CI too"
);

// 4. A string that will not parse must NOT be rewritten. Silently mangling an
//    unrecognised connection string is worse than passing it through.
assert.equal(
  withoutTransactionPooler("not a url at all"),
  "not a url at all",
  "an unparseable value is returned as given"
);
assert.equal(
  databaseHost("not a url at all"),
  "unparseable",
  "…and reports itself honestly rather than throwing mid-deploy"
);

// 5. THE ASSERTION THAT EARNS ITS PLACE: the resolver used by the migration
//    command corrects a mislabelled variable rather than trusting its name.
//    This is the exact staging state, reproduced.
const staging = {
  CODIQ_POSTGRES_URL_UNPOOLED: POOLED,
  CODIQ_POSTGRES_URL: POOLED,
  DATABASE_URL: POOLED,
};
assert.equal(
  resolveCodiqMigrationDatabaseUrl(staging),
  DIRECT,
  "a variable NAMED unpooled that holds a pooled url must not reach `prisma migrate deploy`"
);

// …and the ordinary case still prefers the explicitly configured direct url.
assert.equal(
  resolveCodiqMigrationDatabaseUrl({
    CODIQ_POSTGRES_URL_UNPOOLED: DIRECT,
    CODIQ_POSTGRES_URL: POOLED,
  }),
  DIRECT,
  "the dedicated variable is still preferred when it is correct"
);

// …and with no dedicated variable at all it falls back and still corrects.
assert.equal(
  resolveCodiqMigrationDatabaseUrl({ CODIQ_POSTGRES_URL: POOLED }),
  DIRECT,
  "the fallback path is corrected too — an environment with only one variable is the common case"
);

console.log(
  JSON.stringify(
    {
      suite: "database-url",
      status: "passed",
      summary: {
        rewrites: "supabase transaction pooler (6543) only",
        untouched: ["already-direct", "other hosts", "localhost", "unparseable"],
        guarantees: "prisma migrate deploy never receives a transaction-pooled connection",
      },
    },
    null,
    2
  )
);
