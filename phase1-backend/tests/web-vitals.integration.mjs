/**
 * ق-327 — speed measured on real visitors' devices, kept in our own database.
 *
 *   1. A page sends its numbers with no session; they are stored with the page kind and the
 *      device class only — the table has no column that could name a visitor (no address, no
 *      browser string, no path, no session).
 *   2. A wrong metric, an impossible value or a long batch is refused by name.
 *   3. One address has a budget: past it the answer is 429 and nothing more is stored.
 *   4. The owner reads the 75th percentile per page kind and metric over the days he picks; a
 *      merchant's session cannot.
 *   5. Samples older than the retention window are swept.
 *   6. ق-355: a page that crashed reports its kind, boundary and error type to the server's log —
 *      and nothing else: a message, a path or a strange type name is refused.
 *
 * Run: pnpm web-vitals:test
 */
import assert from "node:assert/strict";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `wv${Date.now().toString(36)}`;
const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const { sweepOperationalRetention } = await import("../src/services/retention-job.ts");
const { RETENTION_DAYS } = await import("../src/services/retention.ts");
const { VITALS_BUDGET, CRASH_BUDGET } = await import("../src/modules/web-vitals/service.ts");
const { logger } = await import("../src/logging/logger.ts");
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "web-vitals-test-secret-only-not-for-production"
);

const send = (body) => request("/public/vitals", { method: "POST", body });
/** The helper clears the rate limits before every write; the budget needs them kept. */
const sendKeepingBudget = async (body) => {
  const answer = await fetch(`${base}/public/vitals`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: answer.status };
};
const batch = (metrics, surface = "market", device = "mobile") => ({ surface, device, metrics });

try {
  await prisma.$executeRawUnsafe("TRUNCATE TABLE web_vital_samples, storefront_rate_limits");

  // ---------- 1. stored, and nothing that names the visitor ----------
  const sent = await send(
    batch([
      { name: "LCP", value: 1800 },
      { name: "CLS", value: 0.05 },
      { name: "INP", value: 120 },
    ])
  );
  assert.equal(sent.status, 204, JSON.stringify(sent.payload));
  assert.equal(await prisma.webVitalSample.count(), 3);
  const columns = await prisma.$queryRawUnsafe(
    "SELECT column_name FROM information_schema.columns WHERE table_name = 'web_vital_samples' " +
      "ORDER BY column_name"
  );
  assert.deepEqual(
    columns.map((row) => row.column_name),
    ["device", "id", "metric", "recorded_at", "surface", "value"],
    "no column can carry an address, a browser string, a path or a session"
  );

  // ---------- 2. refused by name ----------
  for (const [body, why] of [
    [batch([{ name: "FID", value: 10 }]), "an unknown metric"],
    [batch([{ name: "LCP", value: -1 }]), "a negative time"],
    [batch([{ name: "CLS", value: 50 }]), "an impossible shift"],
    [batch([{ name: "LCP", value: 10 }], "checkout-page"), "an unknown page kind"],
    [batch(Array.from({ length: 6 }, () => ({ name: "LCP", value: 10 }))), "a long batch"],
  ]) {
    const refused = await send(body);
    assert.equal(refused.status, 422, `${why}: ${JSON.stringify(refused.payload)}`);
  }

  // ---------- 3. one address has a budget ----------
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  for (let n = 0; n < VITALS_BUDGET.limit; n += 1) {
    const ok = await sendKeepingBudget(
      batch([{ name: "TTFB", value: 300 }], "storefront", "desktop")
    );
    assert.equal(ok.status, 204, JSON.stringify(ok.payload));
  }
  const over = await sendKeepingBudget(
    batch([{ name: "TTFB", value: 300 }], "storefront", "desktop")
  );
  assert.equal(over.status, 429, JSON.stringify(over.payload));
  assert.equal(
    await prisma.webVitalSample.count({ where: { metric: "TTFB" } }),
    VITALS_BUDGET.limit,
    "nothing past the budget is stored"
  );
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

  // ---------- 4. the owner reads the 75th percentile ----------
  for (const value of [1000, 2000, 3000, 4000]) {
    const more = await send(batch([{ name: "LCP", value }], "storefront", "mobile"));
    assert.equal(more.status, 204);
  }
  const owner = await platformOwnerToken(request, testId);
  const read = await request("/platform/vitals?days=7", { token: owner });
  assert.equal(read.status, 200, JSON.stringify(read.payload));
  const row = read.payload.rows.find(
    (r) => r.surface === "storefront" && r.metric === "LCP" && r.device === "mobile"
  );
  assert.ok(row, JSON.stringify(read.payload.rows));
  assert.equal(row.samples, 4);
  assert.equal(row.p75, 3250, "percentile_cont over 1000…4000");
  assert.equal(row.rating, "needs-improvement", "LCP 3.25 s is between 2.5 and 4 s");
  assert.equal(read.payload.days, 7);
  const badDays = await request("/platform/vitals?days=400", { token: owner });
  assert.equal(badDays.status, 422);

  const merchant = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "m",
    phone: `+96479${String(Date.now()).slice(-8)}`,
    password: "WebVitals!2026",
  });
  const denied = await request("/platform/vitals", { token: merchant.token });
  assert.ok([401, 403].includes(denied.status), `merchant read: ${denied.status}`);
  const anonymous = await request("/platform/vitals");
  assert.equal(anonymous.status, 401);

  // ---------- 5. old samples are swept ----------
  const before = await prisma.webVitalSample.count();
  const swept = await sweepOperationalRetention({
    now: new Date(Date.now() + (RETENTION_DAYS.webVitals + 1) * 86_400_000),
  });
  assert.equal(swept.byTable["web_vital_samples"], before);
  assert.equal(await prisma.webVitalSample.count(), 0);

  // ---------- 6. a crash in a visitor's browser reaches the log, and only its type ----------
  const logged = [];
  const realWarn = logger.warn;
  logger.warn = (event, fields) => {
    if (event === "client.crash") logged.push(fields);
    else realWarn.call(logger, event, fields);
  };
  try {
    const crash = { surface: "merchant", boundary: "page", kind: "TypeError" };
    const reported = await request("/public/client-errors", { method: "POST", body: crash });
    assert.equal(reported.status, 204, JSON.stringify(reported.payload));
    assert.deepEqual(logged, [crash], "the log holds the three facts and nothing more");
    // ق-577: and the line, of a build whose maps are not here: as the browser said it.
    const lined = { ...crash, at: "OrderPage-Ab_1-x.js:3:4512" };
    await request("/public/client-errors", { method: "POST", body: lined });
    const at = { file: "OrderPage-Ab_1-x.js", line: 3, column: 4512 };
    assert.deepEqual(logged.pop(), { ...crash, at });
    for (const [why, body] of [
      ["a message", { ...crash, message: "Cannot read 'phone' of 07701234567" }],
      ["a path", { ...crash, path: "/merchant/stores/x/orders/42" }],
      ["a sentence as the type", { ...crash, kind: "TypeError: x is undefined" }],
      ["an unknown boundary", { ...crash, boundary: "shell" }],
      ["an address as the line", { ...crash, at: "https://x.test/orders/42:1:1" }],
      ["a way out of the folder", { ...crash, at: "../../package.js:1:1" }],
    ]) {
      const refused = await request("/public/client-errors", { method: "POST", body });
      assert.equal(refused.status, 422, `${why} is refused`);
    }
    assert.equal(logged.length, 1, "nothing refused reached the log");
    let last = 0;
    for (let index = 0; index <= CRASH_BUDGET.limit; index += 1) {
      const answer = await fetch(`${base}/public/client-errors`, {
        method: "POST",
        headers: { origin: base, "content-type": "application/json" },
        body: JSON.stringify(crash),
      });
      last = answer.status;
    }
    assert.equal(last, 429, "one address cannot flood the log");
  } finally {
    logger.warn = realWarn;
  }

  console.log("web-vitals.integration OK");
} finally {
  await prisma.$executeRawUnsafe("TRUNCATE TABLE web_vital_samples, storefront_rate_limits");
  server.close();
  await prisma.$disconnect();
}
