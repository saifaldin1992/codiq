/**
 * ق-155 — the one door migrations go through.
 *
 * A migration holds a lock for its whole length, which the pooler does not keep. So its address
 * comes from `resolveCodiqMigrationDatabaseUrl`, which makes it a direct one whatever the variable
 * holds, and one line of the log says when it had to. The log is public: it names no host.
 *
 * Run: pnpm phase1:db:migrate
 */
import pg from "pg";
import { APP_ROLE } from "../src/db/app-role.js";
import { isPooled, resolveCodiqMigrationDatabaseUrl } from "../src/db/database-url.js";
import { applyAppRole } from "./apply-app-role.js";
import { migratePatiently } from "./patient-migrate.js";

const requested =
  process.env.CODIQ_POSTGRES_URL_UNPOOLED ??
  process.env.CODIQ_POSTGRES_URL ??
  process.env.DATABASE_URL ??
  "";
const resolved = resolveCodiqMigrationDatabaseUrl();

console.log(
  isPooled(requested)
    ? "[migrate] the address given goes through the pooler; the migrations use the database's direct one. " +
        "Copy the address without «-pooler» into CODIQ_DB_URL_DIRECT when convenient."
    : "[migrate] on a direct connection"
);

/**
 * An extension in another schema, behind a pinned search_path.
 *
 * A host may keep extensions in a schema of their own, on its roles' default search_path. A Prisma
 * url carrying `?schema=public` REPLACES that search_path with `public` alone, and the search-index
 * migration then dies half-way with `operator class "gin_trgm_ops" does not exist`.
 *
 * So the condition is checked BEFORE prisma runs, and the message names the fix.
 */
const EXTENSIONS_WE_USE = ["pg_trgm", "btree_gist"];
async function preflightExtensionSchemas(url: string) {
  const parsed = new URL(url);
  const pinned = parsed.searchParams.get("schema");
  if (!pinned) return;
  for (const key of [
    "schema",
    "pgbouncer",
    "connection_limit",
    "pool_timeout",
    "connect_timeout",
    "statement_cache_size",
  ])
    parsed.searchParams.delete(key);
  const client = new pg.Client({ connectionString: parsed.toString() });
  try {
    await client.connect();
    const { rows } = await client.query<{ extname: string; schema: string }>(
      "SELECT e.extname, n.nspname AS schema FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = ANY($1)",
      [EXTENSIONS_WE_USE]
    );
    const elsewhere = rows.filter((row) => row.schema !== pinned);
    if (elsewhere.length) {
      console.error(
        `[migrate] ${elsewhere.map((row) => `${row.extname} is installed in schema "${row.schema}"`).join(", ")}, ` +
          `but the url pins search_path to "${pinned}" (?schema=${pinned}), so its operators are invisible to the migrations.\n` +
          `[migrate] Fix: remove "schema=${pinned}" from the database url (the role's own search_path reaches them), ` +
          `or move the extension: ALTER EXTENSION <name> SET SCHEMA ${pinned};`
      );
      process.exit(1);
    }
  } catch (error) {
    // A preflight that cannot connect must not mask prisma's own, better, connection error.
    console.warn(
      `[migrate] extension preflight skipped: ${error instanceof Error ? error.message : String(error)}`
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}
await preflightExtensionSchemas(resolved);

const code = await migratePatiently(resolved, "prisma/schema.prisma").catch((error) => {
  console.error(
    `[migrate] could not start prisma: ${error instanceof Error ? error.message : String(error)}`
  );
  return 1;
});
if (code !== 0) process.exit(code);
// ق-402: the server's role is granted again after every migration, so that a table this one
// created is covered from its first day.
try {
  const outcome = await applyAppRole(resolved, process.env.CODIQ_APP_DB_PASSWORD);
  console.log(
    outcome === "applied"
      ? `[migrate] ${APP_ROLE}: grants and time limits applied`
      : `[migrate] ${APP_ROLE} does not exist here — the server would connect as the owner`
  );
  process.exit(0);
} catch (error) {
  console.error(
    `[migrate] could not grant ${APP_ROLE}: ${error instanceof Error ? error.message : String(error)}`
  );
  process.exit(1);
}
