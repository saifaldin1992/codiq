/**
 * An app on a free port and a JSON `request` with the trusted origin, a bearer token, and the
 * storefront rate limits cleared before every write — the shape most API suites repeat.
 */
export async function startJsonApp(createApp, prisma) {
  const app = createApp();
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, { method = "GET", body, token, headers } = {}) {
    if (method !== "GET") await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
    const init = { method, headers: { origin: base, ...headers } };
    if (token) init.headers.authorization = `Bearer ${token}`;
    if (body !== undefined) {
      init.headers["content-type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    const response = await fetch(`${base}${path}`, init);
    const text = await response.text();
    return { status: response.status, payload: text ? JSON.parse(text) : null };
  }
  return { server, base, request };
}

/**
 * The whole preamble of an API suite against the test database: the session secret, the guarded
 * database URL, the app and Prisma imported after both are set, and `startJsonApp` on top.
 */
export async function startTestApi(sessionSecret) {
  process.env.SESSION_JWT_SECRET = sessionSecret;
  const { assertSafeTestDatabaseUrl } = await import("./test-database-guard.ts");
  const testDatabaseUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
  process.env.DATABASE_URL = testDatabaseUrl;
  process.env.CODIQ_POSTGRES_URL = testDatabaseUrl;
  const { createApp } = await import("../../src/http/app.ts");
  const { prisma } = await import("../../src/db/prisma.ts");
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  return { prisma, ...(await startJsonApp(createApp, prisma)) };
}
