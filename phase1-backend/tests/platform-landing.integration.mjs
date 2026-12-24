/**
 * Ideas study ع-13 — the landing page's own words.
 *
 *   1. The owner writes testimonials in; a visitor sees only the published ones, and only the
 *      words (no order, no publish flag). With none published the list is empty and the page
 *      leaves the section out.
 *   2. Twelve at most: the thirteenth is refused by name.
 *   3. The live numbers are null below their floor and the real count above it — never a small
 *      number on the page. An order counts once it is completed (ق-501).
 *   4. Only the platform writes them: no session and a merchant's session are both refused.
 *
 * Run: pnpm platform-landing:test
 */
import assert from "node:assert/strict";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `pl${Date.now().toString(36)}`;
const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const { LIVE_FLOORS, MAX_TESTIMONIALS, worthSaying } =
  await import("../src/modules/platform-landing/service.ts");
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "platform-landing-test-secret-only-not-for-production"
);

const words = (n) => ({
  authorName: `${testId} تاجر ${n}`,
  storeName: `متجر ${n}`,
  quote: `من أوّل أسبوع صارت الطلبات تصل مرتّبة، رقم ${n}.`,
});

try {
  const owner = await platformOwnerToken(request, testId);
  const write = (body, path = "", method = "POST") =>
    request(`/platform/testimonials${path}`, { method, token: owner, body });
  const visitorSees = async () => {
    const seen = await request("/public/landing");
    assert.equal(seen.status, 200, JSON.stringify(seen.payload));
    return seen.payload;
  };

  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "m",
    phone: `+96478${String(Date.now()).slice(-8)}`,
    password: "PlatformLanding!2026",
  });
  // A thousand customers' orders, one of them not finished: read first, as the counts are kept.
  const { deliveredOrders: floor } = LIVE_FLOORS;
  const before = await prisma.storeOrder.count({ where: { status: "completed" } });
  await prisma.storeOrder.createMany({
    data: Array.from({ length: floor + 1 }, (_, i) => ({
      storeId: store.id,
      orderNumber: String(1001 + i),
      status: i === 0 ? "out_for_delivery" : "completed",
      source: "storefront",
      customerName: "زبون",
      shippingGovernorate: "Baghdad",
      totalIqd: 1000,
      subtotalIqd: 1000,
    })),
  });
  assert.equal((await visitorSees()).numbers.deliveredOrders, before + floor);

  // ---------- 1. only the published words reach a visitor ----------
  const draft = await write(words(1));
  assert.equal(draft.status, 201, JSON.stringify(draft.payload));
  assert.equal(draft.payload.testimonial.isPublished, false, "a new one waits unpublished");
  const mine = (landing) => landing.testimonials.filter((row) => row.authorName.startsWith(testId));
  assert.deepEqual(mine(await visitorSees()), [], "a draft is not on the page");

  const { id } = draft.payload.testimonial;
  const published = await write({ ...words(1), isPublished: true }, `/${id}`, "PUT");
  assert.equal(published.status, 200, JSON.stringify(published.payload));
  const shown = mine(await visitorSees());
  assert.equal(shown.length, 1);
  assert.deepEqual(Object.keys(shown[0]).sort(), ["authorName", "id", "quote", "storeName"]);
  assert.equal(shown[0].quote, words(1).quote);

  const tooShort = await write({ ...words(2), quote: "ممتاز" });
  assert.equal(tooShort.status, 422, "a quote of a word says nothing");

  // ---------- 2. twelve at most ----------
  const room = MAX_TESTIMONIALS - (await prisma.platformTestimonial.count());
  for (let n = 0; n < room; n += 1) {
    const made = await write(words(10 + n));
    assert.equal(made.status, 201, JSON.stringify(made.payload));
  }
  const full = await write(words(99));
  assert.equal(full.status, 409, JSON.stringify(full.payload));
  assert.equal(full.payload.error.code, "TESTIMONIALS_FULL");
  const listed = await request("/platform/testimonials", { token: owner });
  assert.equal(listed.status, 200);
  assert.equal(listed.payload.testimonials.length, MAX_TESTIMONIALS);

  const gone = await request(`/platform/testimonials/${id}`, { method: "DELETE", token: owner });
  assert.equal(gone.status, 204);
  assert.deepEqual(mine(await visitorSees()), [], "a deleted one leaves the page");

  // ---------- 3. a number worth saying, or none ----------
  assert.equal(worthSaying(LIVE_FLOORS.stores - 1, LIVE_FLOORS.stores), null);
  assert.equal(worthSaying(LIVE_FLOORS.stores, LIVE_FLOORS.stores), LIVE_FLOORS.stores);
  const { numbers } = await visitorSees();
  for (const [key, floor] of Object.entries(LIVE_FLOORS)) {
    const value = numbers[key];
    assert.ok(value === null || value >= floor, `${key}: ${value} is under its floor ${floor}`);
  }

  // ---------- 4. the platform's alone ----------
  const anonymous = await request("/platform/testimonials", { method: "POST", body: words(3) });
  assert.ok([401, 403].includes(anonymous.status), String(anonymous.status));
  const merchant = await request("/platform/testimonials", { token: store.token });
  assert.ok([401, 403].includes(merchant.status), String(merchant.status));

  console.log(JSON.stringify({ suite: "platform-landing", status: "passed" }));
} finally {
  await prisma.storeOrder.deleteMany({ where: { store: { slug: `${testId}-m` } } }).catch(() => {});
  await prisma.platformTestimonial
    .deleteMany({ where: { authorName: { startsWith: testId } } })
    .catch(() => {});
  server.close();
  await prisma.$disconnect();
}
