/** ق-402 — creates and grants the server's role, `codiq_app` (see src/db/app-role.ts). */
import { readFileSync } from "node:fs";
import pg from "pg";
import { APP_ROLE } from "../src/db/app-role.js";

const GRANTS = new URL("../../deploy/database/least-privilege.sql", import.meta.url);

/**
 * As the owner, after the migrations: creates the role when a password is given (or changes its
 * password), then grants it exactly what the file says. Without a password and without the role,
 * nothing is done: a developer's machine and the tests have one role.
 */
export async function applyAppRole(
  ownerUrl: string,
  password: string | undefined
): Promise<"applied" | "absent"> {
  const address = new URL(ownerUrl);
  const known = new Set(["sslmode", "application_name"]);
  for (const key of [...address.searchParams.keys()])
    if (!known.has(key)) address.searchParams.delete(key);
  const client = new pg.Client({ connectionString: address.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [
      APP_ROLE,
    ]);
    if (!rowCount && !password?.trim()) return "absent";
    if (password?.trim())
      await client.query(
        `${rowCount ? "ALTER" : "CREATE"} ROLE ${APP_ROLE} LOGIN PASSWORD ${client.escapeLiteral(password.trim())}`
      );
    await client.query(readFileSync(GRANTS, "utf8"));
    return "applied";
  } finally {
    await client.end();
  }
}
