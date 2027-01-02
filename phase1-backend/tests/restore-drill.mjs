/**
 * 24-ج — the restore drill, measured. `pnpm backup:drill` (after `pnpm build`).
 *
 * Runs the REAL tools end to end — `backup:run --to-file` (pg_dump → encrypted envelope) and
 * `backup:restore --from-file` (decrypt → pg_restore in one transaction) — into a brand-new empty
 * database beside the test database, then proves the copy rather than trusting «no error»:
 *
 *   · the same migrations, the same tables, and the same row count in EVERY table;
 *   · the built server, started on the copy, answers /api/ready.
 *
 * Each step is timed and the drill database is dropped at the end. Only ever the SAFE TEST
 * database (test-database-guard refuses anything else): a drill never touches production.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { applyAppRole } from "../scripts/apply-app-role.ts";
import { killTree } from "./helpers/child-process.mjs";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";

const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const source = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
const sourceUrl = new URL(source);
const drillName = `codiq_drill_${Date.now().toString(36)}`;
const drillUrl = new URL(source);
drillUrl.pathname = `/${drillName}`;
const work = mkdtempSync(join(tmpdir(), "codiq-drill-"));
const dumpFile = join(work, "drill.dump.enc");
const key = randomBytes(48).toString("base64");
const timings = {};

function timed(name, run) {
  const started = Date.now();
  const result = run();
  timings[name] = Date.now() - started;
  return result;
}

function pnpm(args, env) {
  const run = spawnSync("pnpm", ["-s", ...args], {
    env: { ...process.env, ...env },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (run.status !== 0) throw new Error(`pnpm ${args[0]} failed:\n${run.stderr || run.stdout}`);
  return run.stdout;
}

async function census(url) {
  const db = new PrismaClient({ datasourceUrl: url });
  try {
    const tables = await db.$queryRaw`
      SELECT table_name AS name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`;
    const counts = {};
    for (const { name } of tables) {
      const [row] = await db.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "${name}"`);
      counts[name] = row.n;
    }
    return counts;
  } finally {
    await db.$disconnect();
  }
}

const admin = new PrismaClient({ datasourceUrl: source });
let web;
try {
  const before = await census(source);
  const envelope = { CODIQ_BACKUP_ENCRYPTION_KEY: key };
  timed("backupMs", () =>
    pnpm(["backup:run", "--to-file", dumpFile], {
      ...envelope,
      CODIQ_POSTGRES_URL_UNPOOLED: source,
      CODIQ_POSTGRES_URL: source,
      DATABASE_URL: source,
    })
  );
  // A server beside the drill goes on writing: the copy is of a moment between these two counts.
  const later = await census(source);
  await admin.$executeRawUnsafe(`CREATE DATABASE "${drillName}"`);
  timed("restoreMs", () =>
    pnpm(
      [
        "backup:restore",
        "--from-file",
        dumpFile,
        "--target",
        drillUrl.toString(),
        "--confirm-overwrite",
        `${sourceUrl.hostname}/${drillName}`,
      ],
      envelope
    )
  );
  const started = Date.now();
  const after = await census(drillUrl.toString());
  timings.verifyMs = Date.now() - started;
  const between = (t) =>
    after[t] >= Math.min(before[t], later[t]) && after[t] <= Math.max(before[t], later[t]);
  const differ = Object.keys({ ...before, ...after }).filter((t) => !between(t));
  if (differ.length)
    throw new Error(`row counts differ: ${differ.map((t) => `${t} ${before[t]}→${after[t]}`)}`);

  // The copy carries no grants (--no-acl); the deploy that follows a restore gives them (ق-402).
  await applyAppRole(drillUrl.toString(), process.env.CODIQ_APP_DB_PASSWORD);
  const up = Date.now();
  ({ web } = startWebServer({ port: 3315, dbUrl: drillUrl.toString() }));
  await waitUntilUp("http://127.0.0.1:3315/api/ready");
  const ready = await fetch("http://127.0.0.1:3315/api/ready");
  if (ready.status !== 200) throw new Error(`/api/ready answered ${ready.status} on the copy`);
  timings.serverReadyMs = Date.now() - up;

  const rows = Object.values(before).reduce((sum, n) => sum + n, 0);
  console.log(
    JSON.stringify(
      {
        suite: "restore-drill",
        ok: true,
        tables: Object.keys(before).length,
        rows,
        migrations: before._prisma_migrations,
        dumpBytes: statSync(dumpFile).size,
        timings,
        totalMs: timings.backupMs + timings.restoreMs + timings.verifyMs + timings.serverReadyMs,
      },
      null,
      2
    )
  );
} finally {
  if (web) await killTree(web);
  await admin
    .$executeRawUnsafe(`DROP DATABASE IF EXISTS "${drillName}" WITH (FORCE)`)
    .catch((error) => console.error(`drop ${drillName}: ${error.message}`));
  await admin.$disconnect();
  rmSync(work, { recursive: true, force: true });
}
