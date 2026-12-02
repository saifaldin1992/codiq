/**
 * ق-258 — Supabase's Data API reaches nothing.
 *
 * Supabase grants the roles `anon` and `authenticated` every table in `public` and serves them over
 * PostgREST/GraphQL to anyone with the project's anon key, which is public. This recreates that
 * shape on the test database (the two roles, their grants, the default privileges that hand them
 * each new table), applies the migration, and asserts both roles hold nothing — on the tables that
 * exist and on a table created afterwards.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";

const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const testUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
const migration = readFileSync(
  "prisma/migrations/20261202090000_close_supabase_data_api/migration.sql",
  "utf8"
);

const client = new pg.Client({ connectionString: testUrl.split("?")[0] });
await client.connect();
const ROLES = ["anon", "authenticated"];
const grants = async () =>
  Number(
    (
      await client.query(
        `SELECT count(*) FROM information_schema.role_table_grants
          WHERE table_schema = 'public' AND grantee = ANY($1)`,
        [ROLES]
      )
    ).rows[0].count
  );
try {
  for (const role of ROLES) {
    await client.query(
      `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN CREATE ROLE ${role} NOLOGIN; END IF; END $$`
    );
    await client.query(`GRANT ALL ON ALL TABLES IN SCHEMA public TO ${role}`);
    await client.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO ${role}`);
  }
  assert.ok((await grants()) > 0, "the Supabase shape was recreated");

  await client.query(migration);
  assert.equal(await grants(), 0, "anon/authenticated still hold grants on existing tables");

  await client.query(`CREATE TABLE public.codiq_after_close (id int)`);
  assert.equal(await grants(), 0, "a table created after the migration was handed to anon");
  console.log(JSON.stringify({ suite: "supabase-data-api", status: "passed" }));
} finally {
  await client.query(`DROP TABLE IF EXISTS public.codiq_after_close`);
  for (const role of ROLES) {
    await client.query(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM ${role}`
    );
    await client.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${role}`);
  }
  await client.end();
}
