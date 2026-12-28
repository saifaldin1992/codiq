/**
 * ق-559 — what stays when a merchant's plan has room for less than he has.
 *
 *   1. SEVEN DAYS: a move to a smaller plan puts nothing away for a week. His dashboard and one
 *      mail say what goes and on which day.
 *   2. WHAT HE CHOSE STAYS, and nothing beside it; a choice is his own things, within the room.
 *   3. HE CHOSE NOTHING: his oldest store stays, its first three categories in view, and the first
 *      thirty products in them. Whoever opens a store put away finds no shop; he still opens it.
 *   4. SEATS: the first employee he added stays, and the others' sessions end.
 *   5. SHOWN BY HAND, a thing put away takes a place in the plan, and is refused without one.
 *      Deleted and restored, it comes back as it was before the plan.
 *   6. SUBSCRIBED AGAIN, all of it comes back as it was: a draft a draft, a hidden one hidden.
 *   7. THE FREE MONTH has had its week: what it leaves goes on its last day, once.
 *   8. THE MONTH'S COUNTS begin on the day of the move: orders and codes.
 *   9. FROM 85 TO 45 the same rule, by the numbers of 45.
 *  10. PICTURES already stored stay; a new one waits for room.
 *  11. A STORE'S STATUS is still the merchant's and the platform's while the plan hides it.
 *
 * Run: pnpm plan-fit:test
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { guestPurchase } from "./helpers/guest-purchase.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { hireInRole } from "./helpers/order-staff.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { planMerchants } from "./helpers/plan-merchants.mjs";
import { standing, twoStores } from "./helpers/two-stores.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const DAY = 86_400_000;
const testId = `fit${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi("plan-fit-test-secret-only");
const { fitDuePlans } = await import("../src/services/plan-fit/due.ts");
const { chooseWhatStays } = await import("../src/services/plan-fit/choose.ts");
const { NOTHING_CHOSEN } = await import("../src/services/plan-fit/stays.ts");
const { planFitView } = await import("../src/services/plan-fit/view.ts");
const { expireLapsedTrials, remindEndingTrials } =
  await import("../src/notifications/trial-expiry-scanner.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
const { balanceOf } = await import("../src/services/message-credit/balance.ts");
const { assertWithinPlanLimit } = await import("../src/services/entitlement.service.ts");

const soon = (days) => new Date(Date.now() + days * DAY);
const near = (iso, days) =>
  assert.ok(Math.abs(new Date(iso) - soon(days)) < 60_000, `${iso} is not ${days} days away`);
const FREE = { stores: 1, categories: 3, products: 30, seats: 1 };

try {
  const owner = await platformOwnerToken(request, testId);
  const next = planMerchants(request, prisma, { testId, owner });
  const active = (who) => ({ merchantId: who.merchantId, status: "active" });
  /** The last day of his free month's own week. */
  const trialEndsIn = (who, days) =>
    prisma.merchantSubscription.updateMany({
      where: active(who),
      data: { startedAt: soon(days - 37), endsAt: soon(days) },
    });
  /** The week after his move has gone by. */
  const weekGone = async (who) => {
    const data = { fitsOn: soon(-0.001) };
    await prisma.merchantSubscription.updateMany({ where: active(who), data });
    await Promise.all([fitDuePlans(), fitDuePlans()]);
  };
  const choose = (who, some) => chooseWhatStays(who.merchantId, { ...NOTHING_CHOSEN, ...some });
  const is = (status, code) => (error) => error.status === status && error.code === code;
  const refused = async (answer, status, code) => {
    const { status: got, payload } = await answer;
    assert.deepEqual([got, payload.error?.code], [status, code], JSON.stringify(payload));
  };
  const notice = async (who) => (await who.on("/availability/notices")).payload.planFit;
  const mails = (who, eventType) =>
    prisma.notificationOutbox.findMany({
      where: { eventType, payload: { path: ["merchantId"], equals: who.merchantId } },
    });
  const seen = async (who) => {
    const now = await standing(prisma, who.merchantId);
    return {
      stores: now.stores.filter((one) => one.isActive).map((one) => one.slug),
      categories: now.categories.filter((one) => !one.hidden).map((one) => one.name),
      products: now.products.filter((one) => one.isActive).map((one) => one.sku),
      seats: now.seats.filter((one) => one.isActive).map((one) => one.id),
    };
  };
  const sorted = (list) => [...list].sort();
  const run = (sku, from, to) =>
    Array.from({ length: to - from + 1 }, (_, at) => `${sku}-${from + at}`);
  const productsOf = async (who, skus) => {
    const where = { sku: { in: skus }, store: { merchantId: who.merchantId } };
    const rows = await prisma.product.findMany({ where, select: { id: true, sku: true } });
    return skus.map((sku) => rows.find((row) => row.sku === sku).id);
  };

  // ── 1. seven days ──────────────────────────────────────────────────────────
  const plain = await next();
  await plain.moveTo("growth");
  const his = await twoStores(prisma, plain);
  const hire = (tag) =>
    hireInRole(request, base, { ...plain, testId, tag, roleCode: "store_staff" });
  const [first, second] = [await hire("first"), await hire("second")];
  const before = await standing(prisma, plain.merchantId);
  assert.equal(await notice(plain), null, "«باقة 45» has room for all of it");
  await assert.rejects(choose(plain, {}), is(409, "PLAN_FIT_NOTHING"));

  await plain.moveTo("free");
  assert.deepEqual(await standing(prisma, plain.merchantId), before, "nothing goes on the day");
  await fitDuePlans();
  assert.deepEqual(await standing(prisma, plain.merchantId), before, "nor within the week");
  const goes = { stores: 1, categories: 2, products: 170, seats: 1 };
  const waiting = await planFitView(plain.merchantId);
  near(waiting.day, 7);
  assert.deepEqual([waiting.room, waiting.goes], [FREE, goes]);
  const said = await notice(plain);
  near(said.goes.on, 7);
  assert.deepEqual(said, {
    planName: "المجانية",
    goes: { ...goes, on: said.goes.on },
    hidden: null,
  });
  const [mail, ...more] = await mails(plain, "subscription.plan_fit");
  assert.equal(more.length, 0, "one mail");
  const letter = renderMessage(mail);
  for (const words of [/متجر واحد/, /170 منتج/, /المجانية/]) assert.match(letter.body, words);

  // ── 3. he chose nothing ────────────────────────────────────────────────────
  await weekGone(plain);
  const stayed = await seen(plain);
  assert.deepEqual(stayed.stores, [plain.slug], "his oldest store");
  assert.deepEqual(sorted(stayed.categories), sorted(["قمصان", "أحذية", "حقائب"]));
  assert.deepEqual(
    sorted(stayed.products),
    sorted([...run("SHOE", 21, 40), ...run("BAG", 21, 30)]),
    "the thirty its shoppers see first"
  );
  const shop = (slug, path = "/products?limit=48") => request(`/store/${slug}${path}`);
  assert.equal((await shop(plain.slug)).payload.products.length, 30);
  assert.equal((await shop(his.newer.slug)).status, 404, "no shop at a store put away");
  const into = await request("/merchant/stores/switch", {
    ...{ method: "POST", token: plain.token, body: { storeSlug: his.newer.slug } },
  });
  const itsOrders = `/merchant/stores/${his.newer.slug}/orders`;
  const inside = await request(itsOrders, { token: into.payload.accessToken });
  assert.equal(inside.status, 200, "and its merchant still opens it");
  const after = await notice(plain);
  assert.deepEqual(after, { planName: "المجانية", goes: null, hidden: goes });

  // ── 4. seats ───────────────────────────────────────────────────────────────
  assert.deepEqual(stayed.seats, [first.id]);
  const asFirst = (path) =>
    request(`/merchant/stores/${plain.slug}${path}`, { token: first.token });
  const works = ({ token }) => request(`/merchant/stores/${plain.slug}/orders`, { token });
  assert.equal((await works(first)).status, 200);
  assert.equal(await notice({ ...plain, on: asFirst }), null, "what the plan hides is the owner's");
  assert.equal((await works(second)).status, 401, "his session ended with his seat");

  // ── 5. shown by hand, deleted and restored ─────────────────────────────────
  const [hiddenOne, draft, inView] = await productsOf(plain, ["SHIRT-9", "SHIRT-1", "SHOE-40"]);
  const show = (id) => plain.on(`/catalog/products/${id}`, "PATCH", { isActive: true });
  const isOn = async (id) => (await prisma.product.findUniqueOrThrow({ where: { id } })).isActive;
  await refused(show(hiddenOne), 403, "PLAN_LIMIT_EXCEEDED");
  assert.equal((await plain.on(`/catalog/products/${inView}`, "DELETE")).status, 200);
  assert.equal((await show(hiddenOne)).status, 200, "one gone, one shown");
  assert.equal(await isOn(hiddenOne), true);
  await refused(show(draft), 403, "PLAN_LIMIT_EXCEEDED");
  const hideCategory = (name, hidden) =>
    plain.on(`/catalog/categories/${his.categories[name]}/hidden`, "PUT", { hidden });
  await refused(hideCategory("قديم", false), 403, "PLAN_LIMIT_EXCEEDED");
  assert.equal((await hideCategory("قديم", true)).status, 204, "hidden is what it is");

  // ── 6. subscribed again ────────────────────────────────────────────────────
  assert.equal((await plain.on(`/catalog/products/${hiddenOne}`, "DELETE")).status, 200);
  for (const id of [inView, hiddenOne]) {
    const back = await plain.on(`/trash/product/${id}/restore`, "POST", {});
    if (id === inView) assert.equal(back.status, 200, JSON.stringify(back.payload));
    else assert.equal(back.payload.error?.code, "PLAN_LIMIT_EXCEEDED", "thirty are in view");
  }
  await plain.moveTo("growth");
  assert.equal((await plain.on(`/trash/product/${hiddenOne}/restore`, "POST", {})).status, 200);
  assert.deepEqual(await standing(prisma, plain.merchantId), before, "all of it, as it was");
  assert.equal(await notice(plain), null);
  assert.equal((await shop(his.newer.slug)).status, 200);

  // ── 2, 7. what he chose, at the end of the free month ──────────────────────
  const chooser = await next();
  const kept = await twoStores(prisma, chooser);
  const had = await standing(prisma, chooser.merchantId);
  assert.equal(await notice(chooser), null, "a free month has weeks yet");
  await trialEndsIn(chooser, 9);
  await remindEndingTrials();
  const [reminder] = await prisma.notificationOutbox.findMany({
    where: { eventType: "trial.ending", recipient: { startsWith: `${testId}.m2@` } },
  });
  assert.match(renderMessage(reminder).body, /170 منتج/, "told three days before the month ends");
  await trialEndsIn(chooser, 4);
  assert.deepEqual((await notice(chooser)).goes.products, 170);
  const five = await productsOf(chooser, run("WATCH", 1, 5));
  const choice = {
    stores: [kept.newer.id],
    categories: [kept.categories["ساعات"]],
    products: five,
  };
  const both = choose(chooser, { stores: [chooser.id, kept.newer.id] });
  await assert.rejects(both, is(422, "PLAN_FIT_TOO_MANY"));
  const elsewhere = choose(chooser, { ...choice, stores: [chooser.id] });
  await assert.rejects(elsewhere, is(422, "PLAN_FIT_NOT_THERE"));
  const notHis = choose(chooser, { stores: [plain.id] });
  await assert.rejects(notHis, is(422, "PLAN_FIT_NOT_THERE"));
  // A branch is chosen with the category it is under; one of another merchant is not there at all.
  const under = (of, parentCategoryId) =>
    prisma.productCategory.update({
      ...{ where: { id: of["حقائب"] }, data: { parentCategoryId } },
    });
  const bags = (of) => choose(chooser, { stores: [chooser.id], categories: [of["حقائب"]] });
  await under(kept.categories, kept.categories["أحذية"]);
  await under(his.categories, his.categories["أحذية"]);
  await assert.rejects(bags(kept.categories), is(422, "PLAN_FIT_BRANCH_ALONE"));
  await assert.rejects(bags(his.categories), is(422, "PLAN_FIT_NOT_THERE"));
  await under(kept.categories, null);
  await under(his.categories, null);
  await choose(chooser, choice);
  assert.equal((await planFitView(chooser.merchantId)).goes.products, 195);
  assert.deepEqual(await standing(prisma, chooser.merchantId), had, "nothing goes before its day");
  await trialEndsIn(chooser, -0.001);
  await Promise.all([expireLapsedTrials(), expireLapsedTrials()]);
  const left = await seen(chooser);
  assert.deepEqual([left.stores, left.categories], [[kept.newer.slug], ["ساعات"]]);
  assert.deepEqual(sorted(left.products), run("WATCH", 1, 5), "what he chose, and nothing beside");
  const landed = await prisma.merchantSubscription.findFirstOrThrow({ where: active(chooser) });
  assert.equal(landed.fitsOn, null, "no second week");

  // Chosen again after the day, it is done at once.
  const other = await productsOf(chooser, ["SHIRT-5", "SHIRT-1"]);
  const again = { stores: [chooser.id], categories: [kept.categories["قمصان"]], products: other };
  await choose(chooser, again);
  const now = await seen(chooser);
  assert.deepEqual([now.stores, now.categories], [[chooser.slug], ["قمصان"]]);
  assert.deepEqual(now.products, ["SHIRT-5"], "and a draft of his stays a draft");
  await chooser.moveTo("growth");
  assert.deepEqual(await standing(prisma, chooser.merchantId), had, "all of it, as it was");
  await chooser.moveTo("free");
  await choose(chooser, choice);
  await chooser.moveTo("growth");
  await weekGone(chooser);
  assert.deepEqual(
    await standing(prisma, chooser.merchantId),
    had,
    "what he chose for the smaller plan is not asked of the larger"
  );

  // ── 8. the month's counts ──────────────────────────────────────────────────
  await prisma.storeOrder.createMany({
    data: Array.from({ length: 40 }, (_, at) => ({
      ...{ storeId: plain.id, orderNumber: `B-${at}`, customerName: "زبون", source: "storefront" },
      ...{ subtotalIqd: 5000, totalIqd: 5000, status: "new", createdAt: soon(-0.01) },
    })),
  });
  const spend = (codes) =>
    prisma.messageCreditEntry.create({
      data: {
        ...{ merchantId: plain.merchantId, storeId: plain.id, kind: "order_code" },
        ...{ channel: "whatsapp", codeId: randomUUID(), monthlyDelta: -codes, extraDelta: 0 },
      },
    });
  await spend(40);
  await plain.moveTo("free");
  assert.equal((await balanceOf(prisma, plain.merchantId)).monthly, 10, "ten codes, all of them");
  const [sold] = await productsOf(plain, ["SHOE-40"]);
  const buy = (n) =>
    guestPurchase({
      ...{ base, ip: `10.9.0.${n}`, slug: plain.slug, productId: sold, n },
      key: `${testId}-${n}-idempotency`,
    });
  for (let n = 1; n <= 30; n += 1) {
    const order = await buy(n);
    assert.equal(order.status, 201, `${n}: ${JSON.stringify(order.payload)}`);
  }
  const over = await buy(31);
  assert.notEqual(over.status, 201, "thirty from the day of the move, and no more");
  await spend(3);
  assert.equal((await balanceOf(prisma, plain.merchantId)).monthly, 7);

  // ── 9. from 85 to 45 ───────────────────────────────────────────────────────
  const large = await next();
  await large.moveTo("pro");
  await twoStores(prisma, large);
  for (const n of [3, 4, 5])
    await prisma.store.create({
      data: {
        ...{ merchantId: large.merchantId, name: `الفرع ${n}`, slug: `${large.slug}-${n}` },
        defaultSubdomain: `${large.slug}-${n}`,
      },
    });
  await prisma.productCategory.createMany({
    data: Array.from({ length: 40 }, (_, at) => ({
      ...{ storeId: large.id, name: `قسم ${at}`, normalizedName: `قسم ${at}`, position: at + 10 },
    })),
  });
  await large.moveTo("growth");
  assert.equal((await seen(large)).stores.length, 5, "a week first");
  await choose(large, { stores: [large.id] });
  await large.moveTo("growth"); // the same plan written again asks him nothing twice
  await weekGone(large);
  const fits = await seen(large);
  assert.equal(fits.stores.length, 1, "the one he chose");
  assert.equal(fits.categories.length, 30);
  await large.moveTo("pro");
  assert.equal((await seen(large)).stores.length, 5);

  // ── 10. pictures ───────────────────────────────────────────────────────────
  const goods = await prisma.product.findMany({
    ...{ where: { storeId: large.id }, take: 110, select: { id: true } },
  });
  const byteSize = 5 * 1024 * 1024;
  await prisma.productImage.createMany({
    data: [...goods, ...goods].map(({ id }, at) => ({
      ...{ storeId: large.id, productId: id, contentType: "image/png", byteSize },
      ...{ objectKey: `${testId}/${at}`, sortOrder: at < goods.length ? 0 : 1 },
    })),
  });
  await large.moveTo("free");
  await weekGone(large);
  const pictures = await prisma.productImage.count({ where: { storeId: large.id } });
  assert.equal(pictures, 220, "none is deleted");
  await assert.rejects(
    () => assertWithinPlanLimit(prisma, large.merchantId, "max_image_storage_mb", 1),
    (error) => error.code === "PLAN_LIMIT_EXCEEDED"
  );

  // ── 11. a store's status under a plan that hides it ────────────────────────
  const slug = `${large.slug}-second`;
  const state = async () => {
    const row = await prisma.store.findUniqueOrThrow({ where: { slug } });
    return [row.status, row.isActive];
  };
  const write = (data) => prisma.store.update({ where: { slug }, data });
  assert.deepEqual(await state(), ["active", false]);
  await write({ status: "paused" });
  assert.deepEqual(await state(), ["paused", false]);
  await write({ isActive: false, status: "suspended" });
  await large.moveTo("pro");
  assert.deepEqual(await state(), ["suspended", false], "the plan does not lift a suspension");
  await write({ status: "active" });
  assert.deepEqual(await state(), ["active", true]);

  console.log(JSON.stringify({ suite: "plan-fit", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
