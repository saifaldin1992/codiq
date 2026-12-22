/**
 * ق-402 — the role the server connects as.
 *
 * `codiq_app` reads and writes rows; it cannot change the schema, and it cannot change or erase a
 * record (money, stock, points, who did what). A statement that runs too long is stopped rather
 * than left to hold the others up. What it may do is written once, in
 * `deploy/database/least-privilege.sql`; every migration applies that file again, so a new table
 * is covered the day it is created. Migrations and backups keep the owner's own address, which the
 * running server never receives.
 */
import type { PrismaClient } from "@prisma/client";

export const APP_ROLE = "codiq_app";

/** The role a connection string signs in as; Supabase's pooler writes `role.<project>`. */
export function roleOf(connectionString: string): string | null {
  try {
    return decodeURIComponent(new URL(connectionString).username).split(".")[0] || null;
  } catch {
    return null;
  }
}

/**
 * The server's address, from the pooled address the owner copied and the one password he chose for
 * `codiq_app`. An address already on that role is returned as it is; null when there is no password
 * to sign in with.
 */
export function appRoleUrl(pooled: string, password: string | undefined): string | null {
  if (roleOf(pooled) === APP_ROLE) return pooled;
  if (!password?.trim()) return null;
  const url = new URL(pooled);
  const project = decodeURIComponent(url.username).split(".").slice(1).join(".");
  url.username = project ? `${APP_ROLE}.${project}` : APP_ROLE;
  url.password = encodeURIComponent(password.trim());
  return url.toString();
}

interface RoleFacts {
  /** The role may change the schema or rewrite the money ledger. */
  unrestricted: boolean;
  /** A statement may run for ever. */
  unlimited: boolean;
}

/** What the connection the server actually has may do — asked of the database, not of a name. */
async function appRoleFacts(prisma: PrismaClient): Promise<RoleFacts> {
  const [facts] = await prisma.$queryRaw<RoleFacts[]>`
    SELECT has_table_privilege('ledger_entries', 'UPDATE')
             OR has_schema_privilege('public', 'CREATE') AS unrestricted,
           current_setting('statement_timeout') = '0' AS unlimited`;
  return facts!;
}

/**
 * At start: a deployed server that could change the schema, or wait for ever, says so once in the
 * log. It serves all the same — the deploy workflow is where such an address is refused.
 */
export async function reportAppRole(
  prisma: PrismaClient,
  log: (message: string, context: RoleFacts) => void
): Promise<RoleFacts | null> {
  const facts = await appRoleFacts(prisma).catch(() => null);
  if (facts && (facts.unrestricted || facts.unlimited)) log("database.role_unrestricted", facts);
  return facts;
}
