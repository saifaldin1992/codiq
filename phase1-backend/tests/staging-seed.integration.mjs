/**
 * ق-554 — the staging site is filled by one command: several stores unlike each other, with their
 * customers and orders, and the owner's panel open over them. A second run adds nothing and undoes
 * nothing; a database that is not the one named, or a site that is not staging, is refused with
 * not one row written; and no password is said aloud or kept in the repository.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { jsonRequest } from "./helpers/json-request.mjs";

process.env.CODIQ_ALLOW_TEST_SWITCHES = "true";
const bucket = await startMotoBucket(5241, "staging-seed");
const { startTestApi } = await import("./helpers/json-app.mjs");
const { prisma, server, base } = await startTestApi("staging-seed-test-secret-not-for-production");
const { databaseIdentity } = await import("../src/db/database-url.ts");
const { stagingSettings } = await import("../scripts/seed/staging-gate.ts");
const request = jsonRequest(base);

const url = process.env.CODIQ_POSTGRES_URL ?? process.env.DATABASE_URL;
const PASSWORD = "Tajriba!Zawraa-26";
const OWNER = { email: "owner.staging@codiq.test", password: "Malik!Dijla-2026x" };
const STAGING = {
  ...process.env,
  NODE_ENV: "production",
  CODIQ_PUBLIC_BASE_URL: "https://staging.example.com",
  CODIQ_STAGING_DATABASE: databaseIdentity(url),
  CODIQ_STAGING_PASSWORD: PASSWORD,
  CODIQ_STAGING_OWNER_EMAIL: OWNER.email,
  CODIQ_STAGING_OWNER_PASSWORD: OWNER.password,
};
const seed = (more = {}) =>
  spawnSync(process.execPath, ["--import", "tsx", "phase1-backend/scripts/seed-staging.ts"], {
    env: { ...STAGING, ...more },
    encoding: "utf8",
  });

/** How many rows every table holds: what a run wrote, wherever it wrote it. */
async function rowsEverywhere() {
  const tables = await prisma.$queryRaw`
    SELECT table_name AS name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`;
  const counts = {};
  for (const { name } of tables) {
    const [row] = await prisma.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "${name}"`);
    counts[name] = row.n;
  }
  return counts;
}
const ok = (answer, status = 200) => {
  assert.equal(answer.status, status, JSON.stringify(answer.payload));
  return answer.payload;
};

async function refusals() {
  // Every Neon database here is `neondb`: the host tells them apart, with `-pooler` or without.
  const zone = "c-2.eu-central-1.aws.neon.tech/neondb";
  const staging = (named, host) =>
    stagingSettings({
      ...STAGING,
      CODIQ_STAGING_DATABASE: named,
      CODIQ_POSTGRES_URL: `postgresql://u:hidden-word@${host}.${zone}?sslmode=require`,
    });
  for (const named of [`ep-one.${zone}`, `ep-one-pooler.${zone}`, `postgresql://u@ep-one.${zone}`])
    for (const host of ["ep-one", "ep-one-pooler"]) assert.ok(staging(named, host), named);
  for (const named of [`ep-two.${zone}`, "neondb", "ep-one", `ep-one.${zone}2`, "// not one"])
    assert.throws(
      () => staging(named, "ep-one"),
      ({ message }) => /مرفوض/.test(message) && !/ep-|neon|hidden-word/.test(message),
      `«${named}» is another database, and the log is not told which`
    );

  const before = await rowsEverywhere();
  const cases = [
    ["the database is not named", { CODIQ_STAGING_DATABASE: "" }, /CODIQ_STAGING_DATABASE/],
    ["another database is named", { CODIQ_STAGING_DATABASE: `ep-two.${zone}` }, /مرفوض/],
    ["the site is production", { CODIQ_PUBLIC_BASE_URL: "https://example.com" }, /staging/],
    ["the site is not said", { CODIQ_PUBLIC_BASE_URL: "" }, /staging/],
    ["no password", { CODIQ_STAGING_PASSWORD: "" }, /CODIQ_STAGING_PASSWORD/],
    ["a short password", { CODIQ_STAGING_PASSWORD: "Qasir!26" }, /CODIQ_STAGING_PASSWORD/],
    ["the owner's is the merchants'", { CODIQ_STAGING_OWNER_PASSWORD: PASSWORD }, /المالك/],
  ];
  for (const [what, more, says] of cases) {
    const run = seed(more);
    assert.equal(run.status, 1, `${what}: ${run.stdout}${run.stderr}`);
    assert.match(run.stderr, says, what);
  }
  assert.deepEqual(await rowsEverywhere(), before, "a refused run wrote nothing");
}

async function firstRun() {
  const run = seed();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  for (const secret of [PASSWORD, OWNER.password, OWNER.email])
    assert.ok(!(run.stdout + run.stderr).includes(secret), "the log is public: no password in it");
  const stores = await prisma.store.findMany({
    orderBy: { slug: "asc" },
    select: {
      slug: true,
      businessType: true,
      governorateKey: true,
      marketStatus: true,
      merchant: {
        select: {
          approvalStatus: true,
          subscriptions: { select: { endsAt: true, plan: { select: { code: true } } } },
        },
      },
      _count: { select: { orders: true, products: true, customers: true } },
    },
  });
  assert.ok(stores.length >= 4, `several stores: ${stores.length}`);
  const kinds = (of) => new Set(stores.map(of)).size;
  assert.equal(
    kinds((store) => store.businessType),
    stores.length,
    "each in its own trade"
  );
  assert.ok(kinds((store) => store.merchant.subscriptions[0].plan.code) >= 3, "on several plans");
  assert.ok(kinds((store) => store.marketStatus) === 3, "in, waiting for, and out of the market");
  assert.ok(stores.some((store) => store.merchant.approvalStatus === "pending"));
  assert.ok(stores.some((store) => store.merchant.subscriptions[0].endsAt !== null));
  const statuses = await prisma.storeOrder.groupBy({ by: ["status"] });
  assert.equal(statuses.length, 8, "an order in every status");
  const bare = await prisma.product.count({ where: { images: { none: {} } } });
  assert.equal(bare, 0, "each product has a picture, or the market would hide it");
  return stores;
}

async function signIn(phone) {
  const body = { identifier: phone, password: PASSWORD };
  return ok(await request("/auth/merchant/login", { method: "POST", body })).accessToken;
}

/** The merchant's own work goes on over the orders he was given. */
async function merchantWorks(token) {
  const at = "/merchant/stores/demo-azya/orders";
  const { orders } = ok(await request(at, { token }));
  assert.equal(orders.length, 11);
  const move = async (id, toStatus) => {
    const { version } = await prisma.storeOrder.findUniqueOrThrow({ where: { id } });
    const body = { toStatus, expectedVersion: version };
    ok(await request(`${at}/${id}/status`, { method: "POST", token, body }));
  };
  const [first, second] = orders.filter((order) => order.status === "new");
  for (const status of ["processing", "preparation", "out_for_delivery", "completed"])
    await move(first.id, status);
  await move(second.id, "cancelled");
}

async function everybodyIsIn() {
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  await merchantWorks(await signIn("07400000001"));
  const shopper = await request("/store/demo-azya/account/login", {
    method: "POST",
    body: { phone: "07400000101", password: PASSWORD },
  });
  const mine = await request("/store/demo-azya/account/orders", {
    token: ok(shopper).accessToken,
  });
  assert.equal(ok(mine).orders.length, 4, "the customer finds her orders");

  const owner = ok(await request("/auth/platform/login", { method: "POST", body: OWNER }));
  const token = owner.accessToken;
  const { merchants } = ok(await request("/platform/merchants", { token }));
  assert.ok(merchants.length >= 4, "the owner's panel is open, and holds the stores");

  const market = ok(await request("/market/stores"));
  assert.deepEqual(
    market.stores.map((store) => store.slug).sort(),
    ["demo-azya", "demo-tech"],
    "the market is shown, with the listed stores alone"
  );
}

/** What was tried by hand stays; nothing is doubled; today's password is the settings'. */
async function secondRun() {
  const mine = { slug: "demo-azya" };
  await prisma.store.update({ where: mine, data: { name: "اسم جرّبه المالك" } });
  const own = await prisma.merchant.create({
    data: { email: "trial@codiq.test", passwordHash: "x".repeat(60), businessName: "تجربة" },
  });
  const before = await rowsEverywhere();
  const next = "Jadid!Furat-2026";
  const run = seed({ CODIQ_STAGING_PASSWORD: next, CODIQ_STAGING_OWNER_EMAIL: "" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.deepEqual(await rowsEverywhere(), before, "a second run adds no row anywhere");
  const { name } = await prisma.store.findUniqueOrThrow({ where: mine });
  assert.equal(name, "اسم جرّبه المالك");
  const kept = await prisma.merchant.findUniqueOrThrow({ where: { id: own.id } });
  assert.equal(kept.passwordHash, own.passwordHash, "another merchant's password is his own");
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  const login = (password) =>
    request("/auth/merchant/login", {
      method: "POST",
      body: { identifier: "07400000002", password },
    });
  assert.equal((await login(PASSWORD)).status, 401);
  ok(await login(next));
}

try {
  await prisma.$executeRawUnsafe(
    "TRUNCATE TABLE merchants, staff, platform_owners, shoppers, storefront_rate_limits CASCADE"
  );
  await prisma.platformSetting.deleteMany({ where: { key: "market.opened_at" } });
  await refusals();
  const stores = await firstRun();
  await everybodyIsIn();
  await secondRun();
  console.log(JSON.stringify({ suite: "staging-seed", status: "passed", stores: stores.length }));
} finally {
  await prisma.platformSetting.deleteMany({ where: { key: "market.opened_at" } });
  server.close();
  bucket.stop();
  await prisma.$disconnect();
}
