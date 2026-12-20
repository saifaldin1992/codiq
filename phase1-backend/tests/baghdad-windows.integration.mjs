/**
 * ق-353 — «the last 7 days» and «the last 30 days» are Baghdad days.
 *
 * Visits, product views and market searches are written under the Baghdad calendar day
 * (`baghdadDay()`), but the windows that read them were cut at `current_date` — the DATABASE's
 * day, which on Supabase is UTC. From 21:00 to midnight UTC the two disagree, so the windows
 * slid by a day: one day too many on one side, one too few on the other.
 *
 * The test makes that disagreement certain instead of waiting for the evening: it moves this
 * database's time zone a day away from Baghdad for the length of the run (and puts it back), then
 * writes rows exactly on each window's edges and asks the three readers what they counted.
 */
import assert from "node:assert/strict";
import { Client } from "pg";

const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const testDatabaseUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = testDatabaseUrl;
process.env.CODIQ_POSTGRES_URL = testDatabaseUrl;
process.env.SESSION_JWT_SECRET ??= "baghdad-windows-secret-only-not-for-production";

const runId = `bw${Date.now()}`;
const sql = new Client({ connectionString: testDatabaseUrl.replace(/\?.*$/, "") });
await sql.connect();
const database = (await sql.query("SELECT current_database() AS name")).rows[0].name;

// A zone whose date is never Baghdad's at this hour: UTC-12 runs 15 hours behind Baghdad, UTC+14
// runs 11 hours ahead.
const baghdadHour = (new Date().getUTCHours() + 3) % 24;
const zone = baghdadHour < 13 ? "Etc/GMT+12" : "Pacific/Kiritimati";
await sql.query(`ALTER DATABASE "${database}" SET timezone TO '${zone}'`);

try {
  const { prisma } = await import("../src/db/prisma.ts");
  const { baghdadDay } = await import("../src/services/store-traffic.service.ts");
  const { popularSearches } = await import("../src/modules/market-catalog/search.service.ts");
  const { recomputeProductStats } = await import("../src/modules/market-catalog/stats.service.ts");
  const { recomputeMarketMetrics } =
    await import("../src/modules/market-stores/metrics.service.ts");
  const { registerMerchantDirect } = await import("./helpers/register-merchant.ts");
  const { merchantWithListedStore } = await import("./helpers/market-store.mjs");

  const today = baghdadDay();
  const daysAgo = (n) => baghdadDay(new Date(Date.now() - n * 24 * 60 * 60 * 1000));
  const dbDay = (await prisma.$queryRaw`SELECT current_date::text AS day`)[0].day;
  assert.notEqual(dbDay, today, `the database's day (${dbDay}) must differ from Baghdad's`);

  // ── 1. the week of searches ──
  const inside = `${runId}-in`;
  const outside = `${runId}-out`;
  await sql.query(
    `INSERT INTO market_search_terms (term, day, searches) VALUES ($1, $2::date, 3), ($3, $4::date, 3)`,
    [inside, daysAgo(6), outside, daysAgo(7)]
  );
  const { terms } = await popularSearches();
  assert.ok(terms.includes(inside), "six Baghdad days ago is inside «this week»");
  assert.ok(!terms.includes(outside), "seven Baghdad days ago is not");

  // ── 2. a product's views, 7 and 30 days ──
  const { store, product } = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
    password: "BaghdadWindows2026!",
  });
  const views = [
    [daysAgo(6), 1],
    [daysAgo(7), 10],
    [daysAgo(29), 100],
    [daysAgo(30), 1000],
  ];
  for (const [day, count] of views)
    await sql.query(
      `INSERT INTO product_views_daily (store_id, product_id, day, views) VALUES ($1, $2, $3::date, $4)`,
      [store.id, product.id, day, count]
    );
  await recomputeProductStats([store.id]);
  const stats = await prisma.productMarketStats.findUniqueOrThrow({
    where: { productId: product.id },
  });
  assert.equal(stats.views7d, 1, "views over the last 7 Baghdad days");
  assert.equal(stats.views30d, 111, "views over the last 30 Baghdad days");

  // ── 3. a store's visits, 30 days ──
  await sql.query(
    `INSERT INTO store_visits_daily (store_id, day, visits, visitors)
     VALUES ($1, $2::date, 5, 5), ($1, $3::date, 50, 50)`,
    [store.id, daysAgo(29), daysAgo(30)]
  );
  await recomputeMarketMetrics([store.id]);
  const metrics = await prisma.storeMarketMetrics.findUniqueOrThrow({
    where: { storeId: store.id },
  });
  assert.equal(metrics.views30d, 5, "store visits over the last 30 Baghdad days");

  console.log(JSON.stringify({ baghdadWindows: { zone, dbDay, today } }));
  console.log("baghdad-windows OK");
  await prisma.$disconnect();
} finally {
  await sql.query(`ALTER DATABASE "${database}" RESET timezone`);
  await sql.end();
}
