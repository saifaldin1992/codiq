/**
 * ق-571 — after the migrations and before the new version goes live, the deploy signs in with the
 * address the server itself will use and tries what the server must never do. It is refused by the
 * database, or the deploy stops with the live site untouched:
 *
 *   1. it is `codiq_app`, on the database the migrations just reached;
 *   2. it cannot create a table, and cannot change or erase a record;
 *   3. its time limits arrive through the pooler, on the connection the server really gets.
 *
 * Nothing is written, and no message names the database: the log is public.
 * Run: pnpm deploy:check-role
 */
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { PrismaClient } from "@prisma/client";
import { APP_ROLE } from "../src/db/app-role.js";
import { resolveCodiqDatabaseUrl } from "../src/db/database-url.js";

const GRANTS = new URL("../../deploy/database/least-privilege.sql", import.meta.url);
const MIGRATIONS = new URL("../../prisma/migrations/", import.meta.url);
const DENIED = "42501";
const LIMITS = {
  statement_timeout: "30s",
  lock_timeout: "10s",
  idle_in_transaction_session_timeout: "1min",
};

/** The records, from the one file that locks them. */
function records(): string[] {
  const [, list] = /REVOKE UPDATE, DELETE ON TABLE\s+([\s\S]+?)\s+FROM codiq_app;/.exec(
    readFileSync(GRANTS, "utf8")
  )!;
  return list.split(",").map((name) => name.trim());
}

function lastMigration(): string {
  const folders = readdirSync(MIGRATIONS, { withFileTypes: true });
  return folders
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .at(-1)!;
}

class Undo extends Error {}

/** Whether the database refuses the statement for want of permission. It is never kept. */
async function refused(db: PrismaClient, sql: string): Promise<boolean> {
  try {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(sql);
      throw new Undo();
    });
  } catch (error) {
    if (error instanceof Undo) return false;
    if ((error as { meta?: { code?: string } }).meta?.code === DENIED) return true;
    throw error;
  }
  return false;
}

async function whatItMayChange(db: PrismaClient): Promise<string[]> {
  const wrong: string[] = [];
  if (!(await refused(db, "CREATE TABLE codiq_role_probe (id int)")))
    wrong.push("يستطيع أن ينشئ جدولاً في القاعدة.");
  for (const table of records()) {
    const [{ column }] = await db.$queryRaw<{ column: string }[]>`
      SELECT attname::text AS column FROM pg_attribute
       WHERE attrelid = ${table}::regclass AND attnum = 1`;
    const change = `UPDATE ${table} SET "${column}" = "${column}" WHERE false`;
    if (!(await refused(db, change))) wrong.push(`يستطيع أن يغيّر السجلّ ${table}.`);
    if (!(await refused(db, `DELETE FROM ${table} WHERE false`)))
      wrong.push(`يستطيع أن يحذف من السجلّ ${table}.`);
  }
  return wrong;
}

/** What is wrong with the address, in sentences for the owner; none when it is right. */
export async function serverRoleProblems(db: PrismaClient): Promise<string[]> {
  const [{ role, ...limits }] = await db.$queryRaw<
    ({ role: string } & Record<keyof typeof LIMITS, string>)[]
  >`
    SELECT current_user::text AS role,
           current_setting('statement_timeout') AS statement_timeout,
           current_setting('lock_timeout') AS lock_timeout,
           current_setting('idle_in_transaction_session_timeout')
             AS idle_in_transaction_session_timeout`;
  if (role !== APP_ROLE) return [`الخادم سيدخل القاعدة بغير الحساب المحدود ${APP_ROLE}.`];
  const late = Object.entries(LIMITS).filter(([name, value]) => limits[name as never] !== value);
  const [{ migrated }] = await db.$queryRaw<{ migrated: boolean }[]>`
    SELECT EXISTS (SELECT 1 FROM _prisma_migrations
                    WHERE migration_name = ${lastMigration()} AND finished_at IS NOT NULL)
           AS migrated`;
  if (!migrated)
    return ["رابطا القاعدة لا يصلان إلى قاعدة واحدة: هجرات المباشر ليست في رابط الخادم."];
  return [
    ...(await whatItMayChange(db)),
    ...late.map(([name, value]) => `الحدّ ${name} لا يصل إلى الاتصال، ويجب أن يكون ${value}.`),
  ];
}

const PATIENCE = { tries: 6, pauseMs: 5_000 };

/** A role just created, or a database that just woke, is asked again before it is judged. */
export async function signIn(db: PrismaClient, { tries, pauseMs } = PATIENCE): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await db.$queryRaw`SELECT 1`;
      return;
    } catch (error) {
      if (attempt === tries) {
        const code = (error as { errorCode?: string }).errorCode ?? "";
        const why = code === "P1000" ? "كلمة السرّ CODIQ_APP_DB_PASSWORD مرفوضة" : `الرمز ${code}`;
        throw new Error(`لم يستطع الخادم أن يدخل القاعدة برابطه (${why.trim()}).`);
      }
      await new Promise((resolve) => setTimeout(resolve, pauseMs));
    }
  }
}

async function main(): Promise<number> {
  const db = new PrismaClient({ datasourceUrl: resolveCodiqDatabaseUrl(), log: [] });
  try {
    await signIn(db);
    const problems = await serverRoleProblems(db);
    for (const problem of problems) console.error(`::error::${problem}`);
    if (!problems.length)
      console.log(`[deploy] ${APP_ROLE}: rows only, ${records().length} records locked, limits on`);
    return problems.length ? 1 : 0;
  } catch (error) {
    // The driver's own words may name the host: only this file's are said.
    const own = error instanceof Error && error.constructor === Error ? error.message : "";
    console.error(`::error::${own || "تعذّر فحص حساب الخادم في القاعدة."} لم يتغيّر الموقع.`);
    return 1;
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exit(await main());
