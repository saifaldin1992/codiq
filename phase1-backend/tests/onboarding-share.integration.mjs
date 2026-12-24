/**
 * Ideas study ع-8, ق-500 — the first path: its steps, what completes them, and its end,
 * «شارك رابط متجرك».
 *
 *   1. the path has six steps, the last one the share, not done on a new store;
 *   2. telling the server he shared marks it, once — a second share keeps the first time;
 *   3. the migration's backfill marks as shared every store whose five earlier steps were
 *      complete, so the card a merchant finished does not come back with a new step in it;
 *      a store with a step still open is left for the card to ask;
 *   4. another store's merchant cannot mark it, and it needs a session;
 *   5. «شاهد كيف يصلك الطلب» is done by an example that was opened, and there is one only once he
 *      has a product: its picture, a governorate he delivers to, and that governorate's fee;
 *   6. «أضف أول منتج» is done once a product was shown to shoppers, not when a draft is saved:
 *      the draft is named so the card can publish it, and hiding it later undoes nothing;
 *   7. a finished path is over for good, whatever happens to the products afterwards.
 *
 * Run: pnpm onboarding-share:test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `obshare-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "onboarding-share-test-secret-only-not-for-production"
);
const MIGRATION = "prisma/migrations/20261231250000_onboarding_share/migration.sql";

try {
  const merchant = (tag, n) =>
    merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+96477${String(Date.now() + n).slice(-8)}`,
      password: "OnboardingSharePass!2026",
    });
  const a = await merchant("a", 1);
  const done = await merchant("done", 2);
  const open = await merchant("open", 3);
  const path = (who) => `/merchant/stores/${who.slug}/onboarding`;
  const read = async (who) => {
    const answer = await request(path(who), { token: who.token });
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload.onboarding;
  };
  const shareStep = (state) => state.steps.find((step) => step.key === "store_shared");

  // 1. six steps; the share is the last and starts undone.
  const start = await read(a);
  assert.equal(start.totalCount, 6, "six steps");
  assert.equal(start.steps.at(-1).key, "store_shared", "the share closes the path");
  assert.equal(shareStep(start).done, false, "a new store has not shared yet");

  // 2. marked once.
  const shared = await request(`${path(a)}/shared`, { method: "POST", token: a.token });
  assert.equal(shared.status, 200, JSON.stringify(shared.payload));
  assert.equal(shareStep(shared.payload.onboarding).done, true);
  const first = (await prisma.store.findUniqueOrThrow({ where: { id: a.id } })).onboardingSharedAt;
  assert.ok(first, "the time is kept");
  await request(`${path(a)}/shared`, { method: "POST", token: a.token });
  const again = (await prisma.store.findUniqueOrThrow({ where: { id: a.id } })).onboardingSharedAt;
  assert.equal(again.getTime(), first.getTime(), "a second share keeps the first time");

  // 3. the backfill, run as the migration wrote it but only over this test's stores.
  for (const who of [done, open]) {
    const product = await prisma.product.create({
      data: { storeId: who.id, sku: `${testId}-${who.slug}`, name: "قميص", priceIqd: 10000 },
    });
    await prisma.deliveryRate.create({
      data: { storeId: who.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
    });
    await prisma.store.update({
      where: { id: who.id },
      data: { isActive: true, onboardingPreviewSeenAt: new Date() },
    });
    if (who === done) {
      await prisma.productImage.create({
        data: {
          storeId: who.id,
          productId: product.id,
          objectKey: `${testId}/${who.slug}.webp`,
          contentType: "image/webp",
          byteSize: 100,
        },
      });
    }
  }
  const beforeBackfill = await read(done);
  assert.equal(beforeBackfill.completedCount, 5, "the five earlier steps are complete");
  assert.equal(beforeBackfill.visible, true, "without the backfill the finished card returns");
  const backfill = /UPDATE stores s[\s\S]*?;/.exec(readFileSync(MIGRATION, "utf8"))[0];
  const scoped = `${backfill.slice(0, -1)} AND s.id = ANY($1::uuid[]);`;
  await prisma.$executeRawUnsafe(scoped, [done.id, open.id]);
  const afterDone = await read(done);
  assert.equal(shareStep(afterDone).done, true, "a store that had finished counts as shared");
  assert.equal(afterDone.visible, false, "…so its finished card stays gone");
  const afterOpen = await read(open);
  assert.equal(shareStep(afterOpen).done, false, "a step still open: the card asks for the share");
  assert.equal(afterOpen.visible, true);

  // 4. the store boundary.
  const foreign = await request(`${path(open)}/shared`, { method: "POST", token: a.token });
  assert.equal(foreign.status, 403, "another store's merchant");
  assert.equal(shareStep(await read(open)).done, false, "…changed nothing");
  assert.equal((await request(`${path(a)}/shared`, { method: "POST" })).status, 401);

  const stepOf = (state, key) => state.steps.find((step) => step.key === key);
  const fresh = await merchant("fresh", 4);
  const seen = () => request(`${path(fresh)}/preview-seen`, { method: "POST", token: fresh.token });
  const fee = 5000;
  for (const [governorate, amountIqd] of [
    ["Al Anbar", 8000],
    ["Baghdad", fee],
  ])
    await prisma.deliveryRate.create({
      data: { storeId: fresh.id, governorate, amountIqd, isEnabled: true },
    });

  // 5. nothing to open yet, so nothing is marked.
  const empty = (await seen()).payload.onboarding;
  assert.equal(empty.preview, null, "no product, no example");
  assert.equal(empty.draft, null);
  assert.equal(stepOf(empty, "order_preview").done, false, "an example never opened is not seen");
  assert.match(stepOf(empty, "first_product").href, /\/products\/add$/, "it opens the add form");

  // 6. a draft is not a product a shopper can buy.
  const catalog = `/merchant/stores/${fresh.slug}/catalog/products`;
  const saved = await request(catalog, {
    method: "POST",
    token: fresh.token,
    body: { name: "عطر الورد", priceIqd: 25000, stockQuantity: 5 },
  });
  assert.equal(saved.status, 201, JSON.stringify(saved.payload));
  const { id } = saved.payload.product;
  const drafted = await read(fresh);
  assert.equal(stepOf(drafted, "first_product").done, false, "a draft leaves the step open");
  assert.deepEqual(drafted.draft, { id, name: "عطر الورد" }, "…and is named, to be published");
  assert.deepEqual(drafted.preview, {
    productId: id,
    productName: "عطر الورد",
    pictureId: null,
    unitPriceIqd: 25000,
    quantity: 1,
    governorate: "Baghdad",
    deliveryFeeIqd: fee,
    totalIqd: 25000 + fee,
  });
  assert.equal(stepOf((await seen()).payload.onboarding, "order_preview").done, true);
  const patch = (isActive) =>
    request(`${catalog}/${id}`, { method: "PATCH", token: fresh.token, body: { isActive } });
  assert.equal((await patch(true)).status, 200);
  const published = await read(fresh);
  assert.equal(stepOf(published, "first_product").done, true, "published: the step is done");
  assert.equal(published.draft, null);
  assert.equal((await patch(false)).status, 200);
  assert.equal(stepOf(await read(fresh), "first_product").done, true, "hiding it undoes nothing");

  // 7. finished once is finished.
  const only = await prisma.product.findFirstOrThrow({ where: { storeId: done.id } });
  const removed = await request(`/merchant/stores/${done.slug}/catalog/products/${only.id}`, {
    method: "DELETE",
    token: done.token,
  });
  assert.ok(removed.status < 300, JSON.stringify(removed.payload));
  const afterDelete = await read(done);
  assert.equal(stepOf(afterDelete, "first_product").done, false, "his only product is gone");
  assert.equal(afterDelete.visible, false, "…and the finished card does not come back");

  console.log("onboarding: six steps, what completes each, and an end that is kept — passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
