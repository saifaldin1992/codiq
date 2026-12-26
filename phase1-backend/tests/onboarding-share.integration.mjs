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
 *   7. a finished path is over for good, whatever happens to the products afterwards;
 *   8. ق-540: with the last step 50 codes are in his credit by themselves, once for the merchant:
 *      not again on another read, two at once, or a second store of his that finishes too. A card
 *      he had hidden does not lose him the gift, and the owner's nought gives none.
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

  // 8. the gift.
  const giftsOf = (who) =>
    prisma.messageCreditEntry.findMany({
      where: { kind: "start_gift", merchant: { stores: { some: { id: who.id } } } },
    });
  const creditOf = async (who) =>
    (await request("/merchant/message-credit", { token: who.token })).payload;
  const finishAllButShare = async (store) => {
    const data = {
      storeId: store.id,
      sku: `${testId}-${store.slug}`,
      name: "حزام",
      priceIqd: 9000,
    };
    const { id: productId } = await prisma.product.create({ data });
    await prisma.productImage.create({
      data: {
        ...{ storeId: store.id, productId, objectKey: `${testId}/${store.slug}.webp` },
        ...{ contentType: "image/webp", byteSize: 100 },
      },
    });
    const governorate = "Baghdad";
    await prisma.deliveryRate.create({
      data: { storeId: store.id, governorate, amountIqd: 3000, isEnabled: true },
    });
    await prisma.store.update({
      where: { id: store.id },
      data: { isActive: true, onboardingPreviewSeenAt: new Date() },
    });
  };
  assert.equal((await giftsOf(open)).length, 0, "a step is still open");
  const starter = await merchant("gift", 5);
  await finishAllButShare(starter);
  await read(starter);
  assert.equal((await giftsOf(starter)).length, 0, "five steps are not six");
  const before = await creditOf(starter);
  const last = () => request(`${path(starter)}/shared`, { method: "POST", token: starter.token });
  await Promise.all([last(), last(), last(), read(starter)]);
  const gifts = await giftsOf(starter);
  assert.deepEqual(
    gifts.map((line) => [line.extraDelta, line.monthlyDelta, line.storeId]),
    [[50, 0, starter.id]],
    "one gift of fifty, in the extra that does not end with the month"
  );
  assert.equal((await creditOf(starter)).left, before.left + 50);
  await read(starter);
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: starter.id } });
  const slug = `${starter.slug}-two`;
  const second = await prisma.store.create({
    data: { merchantId, name: "فرع ثانٍ", slug, defaultSubdomain: slug },
  });
  await finishAllButShare(second);
  await request(`${path(second)}/shared`, { method: "POST", token: starter.token });
  assert.equal((await giftsOf(starter)).length, 1, "once for the merchant, not for each store");
  const lines = await request("/merchant/message-credit/entries", { token: starter.token });
  assert.deepEqual(
    lines.payload.entries.map((line) => [line.kind, line.units, line.amountIqd]),
    [["start_gift", 50, null]],
    "and he reads where it came from"
  );

  const hid = await merchant("hid", 6);
  await request(`${path(hid)}/dismiss`, { method: "POST", token: hid.token });
  await finishAllButShare(hid);
  const key = "message_credit";
  const kept = await prisma.platformSetting.findUnique({ where: { key } });
  const giftIs = (value) =>
    prisma.platformSetting.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
  try {
    await giftIs(JSON.stringify({ startGiftCodes: 0 }));
    await request(`${path(hid)}/shared`, { method: "POST", token: hid.token });
    assert.equal((await giftsOf(hid)).length, 0, "the owner stopped the gift");
    await giftIs(JSON.stringify({ startGiftCodes: 30 }));
    await read(hid);
    assert.deepEqual(
      (await giftsOf(hid)).map((line) => line.extraDelta),
      [30],
      "a hidden card is still his path, and the number is the owner's"
    );
  } finally {
    if (kept) await giftIs(kept.value);
    else await prisma.platformSetting.deleteMany({ where: { key } });
  }

  console.log("onboarding: six steps, what completes each, and an end that is kept — passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
