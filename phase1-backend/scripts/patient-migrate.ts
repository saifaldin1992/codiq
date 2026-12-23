/**
 * ق-461 — a migration that has to wait for a busy table waits a few seconds, not for as long as
 * the table is busy. While it waits, every sale behind it waits too; so it gives up its place, lets
 * them through, and tries again.
 *
 * The limit reaches the migration twice: on the connection here, for every file; and as the first
 * line of each new file (`SET lock_timeout`, held by `pnpm rollback:guard`), because a pooler may
 * drop what a connection asks for. A file is one transaction, so one that gave up left nothing
 * behind: its mark as failed is taken off and it runs again from its first line.
 */
import { spawn } from "node:child_process";
import pg from "pg";

type Patience = { lockTimeoutMs: number; tries: number; pauseMs: number };
const PATIENCE: Patience = { lockTimeoutMs: 5_000, tries: 6, pauseMs: 10_000 };

/** The same address, asking the server for the limit when the connection opens. */
export function withLockTimeout(url: string, lockTimeoutMs: number): string {
  const parsed = new URL(url);
  const asked = parsed.searchParams.get("options");
  parsed.searchParams.delete("options");
  const options = [asked, `-c lock_timeout=${lockTimeoutMs}`].filter(Boolean).join(" ");
  // URLSearchParams writes a space as «+», which Postgres reads as a plus.
  const rest = parsed.searchParams.toString();
  parsed.search = `${rest ? `${rest}&` : ""}options=${encodeURIComponent(options)}`;
  return parsed.toString();
}

function prisma(args: string[], url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.platform === "win32" ? "npx.cmd" : "npx",
      ["prisma", "migrate", ...args],
      // Node 20.12+ refuses to start a `.cmd` without a shell (CVE-2024-27980), which is what
      // `npx.cmd` is on Windows. The arguments are fixed strings and a migration's folder name.
      {
        stdio: "inherit",
        env: { ...process.env, DATABASE_URL: url },
        shell: process.platform === "win32",
      }
    );
    child.on("close", (code) => resolve(code ?? 1));
    child.on("error", reject);
  });
}

/** The migration that gave up waiting for a lock (55P03), or null when something else failed. */
async function gaveUpWaiting(url: string): Promise<string | null> {
  const parsed = new URL(url);
  // what prisma reads and the driver does not
  for (const key of ["schema", "pgbouncer", "connection_limit", "pool_timeout", "options"])
    parsed.searchParams.delete(key);
  const client = new pg.Client({ connectionString: parsed.toString() });
  await client.connect();
  try {
    const { rows } = await client.query<{ migration_name: string }>(
      `SELECT migration_name FROM _prisma_migrations
        WHERE finished_at IS NULL AND rolled_back_at IS NULL AND logs LIKE '%55P03%'`
    );
    return rows[0]?.migration_name ?? null;
  } finally {
    await client.end();
  }
}

/** `prisma migrate deploy`, giving way to the sales it meets. Answers its exit code. */
export async function migratePatiently(
  url: string,
  schema: string,
  patience: Patience = PATIENCE
): Promise<number> {
  const limited = withLockTimeout(url, patience.lockTimeoutMs);
  for (let attempt = 1; ; attempt += 1) {
    const code = await prisma(["deploy", "--schema", schema], limited);
    if (code === 0) return 0;
    const waiting = await gaveUpWaiting(url);
    if (!waiting) return code;
    const undone = await prisma(["resolve", "--rolled-back", waiting, "--schema", schema], limited);
    if (undone !== 0) return undone;
    if (attempt === patience.tries) {
      console.error(
        `[migrate] ${waiting}: the table stayed busy through ${attempt} tries. Nothing changed; run it again at a quieter hour.`
      );
      return code;
    }
    console.log(`[migrate] ${waiting}: the table is busy; try ${attempt + 1} after a pause`);
    await new Promise((resolve) => setTimeout(resolve, patience.pauseMs));
  }
}
