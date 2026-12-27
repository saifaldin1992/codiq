/**
 * The built server, started for one browser suite on its own port, and the wait until it
 * answers. Suites copied these twenty lines each; new ones take them from here.
 */
import { spawn } from "node:child_process";
import { appRoleUrl } from "../../src/db/app-role.ts";

const answers = (url) =>
  fetch(url).then(
    (response) => response.status < 500,
    () => false
  );

/**
 * The database a test's server signs in to: on the role `codiq_app` when CODIQ_APP_DB_PASSWORD is
 * set (CI's browser job), as a deployed one does; the suite's own fixtures stay on the owner's
 * address. Every suite that opens the built server takes it from here (`pnpm server-role:guard`).
 */
export function serverDatabaseEnv(dbUrl) {
  const url = appRoleUrl(dbUrl, process.env.CODIQ_APP_DB_PASSWORD) ?? dbUrl;
  // `undefined` leaves the variable out: a deployed server is not given the owner's address.
  return {
    DATABASE_URL: url,
    CODIQ_POSTGRES_URL: url,
    CODIQ_POSTGRES_URL_UNPOOLED: undefined,
  };
}

export function startWebServer({ port, dbUrl, env = {}, stdio = ["ignore", "ignore", "inherit"] }) {
  const base = `http://127.0.0.1:${port}`;
  const own = { PORT: String(port), ...serverDatabaseEnv(dbUrl), CODIQ_PUBLIC_BASE_URL: base };
  const quiet = { NODE_ENV: "production", CODIQ_NOTIFICATIONS_WORKER: "off" };
  // ق-545: a suite of the market opens it without nine stores; `market-door` alone does not.
  const market = { CODIQ_MARKET_OPEN: "true" };
  const web = spawn("node", ["dist/index.js"], {
    cwd: process.cwd(),
    env: { ...process.env, ...quiet, ...market, ...own, ...env },
    stdio,
  });
  return { web, base };
}

/** Thirty seconds for the server to answer anything but a 5xx. */
export async function waitUntilUp(url) {
  const until = Date.now() + 30_000;
  while (!(await answers(url))) {
    if (Date.now() > until) throw new Error(`Timed out waiting for ${url}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

/** The safe test database, pointed at for this process, with a Prisma client on it. */
export async function testDatabase() {
  const { assertSafeTestDatabaseUrl } = await import("./test-database-guard.ts");
  const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
  process.env.DATABASE_URL = dbUrl;
  process.env.CODIQ_POSTGRES_URL = dbUrl;
  const { prisma } = await import("../../src/db/prisma.ts");
  return { dbUrl, prisma };
}
