/**
 * Ideas study ع-8 — the first path ends with «شارك رابط متجرك».
 *
 *   1. the path has six steps, the last one the share, not done on a new store;
 *   2. telling the server he shared marks it, once — a second share keeps the first time;
 *   3. the migration's backfill marks as shared every store whose five earlier steps were
 *      complete, so the card a merchant finished does not come back with a new step in it;
 *      a store with a step still open is left for the card to ask;
 *   4. another store's merchant cannot mark it, and it needs a session.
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

  console.log(
    "onboarding share: six steps, marked once, backfill keeps finished cards gone — passed"
  );
} finally {
  server.close();
  await prisma.$disconnect();
}
