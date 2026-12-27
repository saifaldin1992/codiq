/**
 * ق-548 — the heavy reads are asked once.
 *
 *   1. The merchant's services are all answered from one read of his exceptions, and as before.
 *   2. A report reaches back a year at most, whichever report it is; a year is answered.
 *   3. The owner's numbers are read once a minute, however often the page is opened.
 *   4. A store that has had today's summary is passed over before its orders are counted.
 *   5. An answer is shared while it is being read, and one that failed is asked for again.
 *
 * Run: pnpm light:reads:test
 */
import assert from "node:assert/strict";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

const testId = `light-${Date.now().toString(36)}`;
process.env.CODIQ_PULSE_KEEP_MS = "60000";
process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "light-reads-test-secret-only-not-for-production"
);
const { scanMerchantDigests } = await import("../src/notifications/merchant-digest-scanner.ts");
const { remembered } = await import("../src/services/short-memory.ts").catch(() => ({}));
const { signUp, addProduct, guestOrder } = firstDayStores({ prisma, base, request, testId });
const DAY = 24 * 60 * 60 * 1000;

/** How many times `model.method` was asked while `run` ran, for the calls `mine` names. */
async function asked(model, method, run, mine = () => true) {
  const real = prisma[model][method];
  let times = 0;
  prisma[model][method] = (query) => {
    if (mine(query)) times += 1;
    return real.call(prisma[model], query);
  };
  try {
    return { times, answer: await run(), counted: () => times };
  } finally {
    prisma[model][method] = real;
  }
}

try {
  const store = await signUp("a", 1);
  const desk = `/merchant/stores/${store.slug}`;

  // 1. one read of the exceptions, and a closed service is still said to be closed.
  const { id: serviceId } = await prisma.service.findUniqueOrThrow({ where: { code: "delivery" } });
  await prisma.availabilityOverride.create({
    data: {
      ...{ scope: "store", storeId: store.id, serviceId, state: "DISABLED", reason: "اختبار" },
      ...{ createdByKind: "platform_owner", createdById: store.id },
    },
  });
  const services = await asked("availabilityOverride", "findMany", () =>
    request(`${desk}/services`, { token: store.token })
  );
  assert.equal(services.answer.status, 200, JSON.stringify(services.answer.payload));
  const said = Object.fromEntries(
    services.answer.payload.services.map((service) => [service.code, service.state])
  );
  assert.equal(said.delivery, "DISABLED");
  assert.equal(said.offers, "AVAILABLE", JSON.stringify(said));
  assert.equal(services.counted(), 1, "one read for every service");

  // 2. a year, and not a day over the leap year's.
  const range = (days) =>
    `from=${new Date(Date.now() - days * DAY).toISOString()}&to=${new Date().toISOString()}`;
  for (const report of [
    "marketing/analytics/summary",
    "marketing/analytics/sales-series",
    "marketing/analytics/top-products",
    "dashboard/home",
    "dashboard/indicators",
  ]) {
    const year = await request(`${desk}/${report}?${range(366)}`, { token: store.token });
    assert.equal(year.status, 200, `${report}: ${JSON.stringify(year.payload)}`);
    const more = await request(`${desk}/${report}?${range(400)}`, { token: store.token });
    assert.deepEqual(
      [more.status, more.payload.error?.code],
      [422, "REPORT_RANGE_TOO_LONG"],
      `${report} over a year`
    );
  }

  // 3. opened three times in the same minute.
  const owner = await platformOwnerToken(request, testId);
  const registered = (query) => Boolean(query?.where?.createdAt && !query.where.stores);
  const pulse = await asked(
    ...["merchant", "count"],
    async () => {
      const pages = [];
      for (let open = 0; open < 3; open += 1)
        pages.push(await request("/platform/pulse?days=30", { token: owner }));
      return pages;
    },
    registered
  );
  assert.deepEqual(
    pulse.answer.map((page) => page.status),
    [200, 200, 200]
  );
  assert.equal(pulse.answer[0].payload.pulse.windowDays, 30);
  assert.deepEqual(pulse.answer[2].payload, pulse.answer[0].payload);
  assert.equal(pulse.counted(), 1, "read once for the three");
  const week = await request("/platform/pulse?days=7", { token: owner });
  assert.equal(week.payload.pulse.windowDays, 7, "and another window is another answer");

  // 4. the evening's summary goes once, and the later rounds of the evening count nothing.
  const lamp = await addProduct(store);
  assert.equal((await guestOrder(store, lamp.id, "بغداد", 1)).status, 201);
  await prisma.notificationSettings.upsert({
    where: { storeId: store.id },
    create: { storeId: store.id, isEnabled: true, dailyDigestEnabled: true, dailyDigestHour: 0 },
    update: { isEnabled: true, dailyDigestEnabled: true, dailyDigestHour: 0 },
  });
  const his = (query) => query?.where?.storeId === store.id;
  const first = await asked("storeOrder", "count", () => scanMerchantDigests(), his);
  assert.ok(first.counted() > 0, "his orders are counted for the first");
  const digests = () =>
    prisma.notificationOutbox.count({
      where: { storeId: store.id, eventType: "merchant.daily_digest" },
    });
  assert.equal(await digests(), 1);
  const again = await asked("storeOrder", "count", () => scanMerchantDigests(), his);
  assert.equal(again.counted(), 0, "and not again that day");
  assert.ok(again.answer.duplicates >= 1, "he is reported as told");
  assert.equal(await digests(), 1);

  // 5. the short memory itself.
  let reads = 0;
  const slow = remembered(60_000, async (key) => {
    reads += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    if (key === "bad") throw new Error("not now");
    return `${key}${reads}`;
  });
  assert.deepEqual(await Promise.all([slow("a"), slow("a")]), ["a1", "a1"]);
  assert.equal(await slow("b"), "b2");
  await assert.rejects(slow("bad"), /not now/);
  await assert.rejects(slow("bad"), /not now/);
  assert.equal(reads, 4, "a failure is not remembered");
  const forgetful = remembered(0, async () => (reads += 1));
  assert.notEqual(await forgetful("a"), await forgetful("a"), "kept for no time at all");

  console.log(JSON.stringify({ suite: "light-reads", status: "passed" }));
} finally {
  await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
}
