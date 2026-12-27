/**
 * ق-546 — small things a merchant, his staff and his shoppers meet on an ordinary day.
 *
 *   1. A shopper reads his own order and nothing the store keeps on it, at the checkout's answer
 *      and on his order's page alike.
 *   2. An order whose completion lost to another in the database is completed all the same.
 *   3. A copied product is sold the way the first one is: brand, market category, price before the
 *      discount, pre-order, limits, instalments and paid add-ons. Its search texts, its pictures
 *      and its stock are not copied.
 *   4. A new option with stock needs the stock permission; without stock it does not.
 *   5. A search that matches more than its list shows says so: products and customers.
 *   6. A picture from an iPhone's camera is refused with the reason, whatever it is named.
 *   7. A deleted product that will not go is logged, and the ones after it go all the same.
 *   8. Trials that will not end do not keep the job on the same page for ever.
 *   9. Visits written together with views that fail are counted once.
 *
 * Run: pnpm everyday:fixes:test
 */
import assert from "node:assert/strict";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { hireInRole } from "./helpers/order-staff.mjs";
import { TINY_PNG } from "./helpers/moto-bucket.mjs";

const testId = `everyday-${Date.now().toString(36)}`;
process.env.CODIQ_VISIT_FLUSH_MS = "3600000";
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "everyday-fixes-test-secret-only-not-for-production"
);
const { purgeExpiredSoftDeletes } = await import("../src/services/soft-delete/purge-job.ts");
const { expireLapsedTrials } = await import("../src/notifications/trial-expiry-scanner.ts");
const traffic = await import("../src/services/store-traffic.service.ts");
const { signUp, addProduct, guestOrder } = firstDayStores({ prisma, base, request, testId });
const DAY = 24 * 60 * 60 * 1000;
const broken = [];

/** While `run` runs, `event` on `table` fails for the rows `when` names, in `raise`'s words. */
async function whileFailing({ table, event, when, raise }, run) {
  const name = `everyday_${broken.length}_fails`;
  broken.push([name, table]);
  await prisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION ${name}() RETURNS trigger AS $$
    BEGIN ${raise} RETURN COALESCE(NEW, OLD); END $$ LANGUAGE plpgsql`);
  await prisma.$executeRawUnsafe(
    `CREATE TRIGGER ${name} BEFORE ${event} ON ${table} FOR EACH ROW WHEN (${when})
     EXECUTE FUNCTION ${name}()`
  );
  try {
    return await run();
  } finally {
    await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS ${name} ON ${table}`);
  }
}

try {
  const a = await signUp("a", 1);
  const of = (path) => `/merchant/stores/${a.slug}${path}`;
  const send = (method, path, body, token = a.token) => request(of(path), { method, token, body });
  const ok = async (answer, status = 200) => {
    const { status: got, payload } = await answer;
    assert.equal(got, status, JSON.stringify(payload));
    return payload;
  };

  // 1.
  const lamp = await addProduct(a);
  const placed = await ok(guestOrder(a, lamp.id, "بغداد", 1), 201);
  const read = await ok(
    request(`/store/${a.slug}/account/orders/${placed.order.id}`, { token: placed.accessToken })
  );
  const kept = ["storeId", "customerId", "version", "source", "receivedIqd", "updatedAt"];
  for (const [where, order] of [
    ["the checkout", placed.order],
    ["his page", read.order],
  ]) {
    const seen = kept.filter((field) => field in order);
    assert.deepEqual(seen, [], `${where} keeps the store's own fields to the store`);
    assert.equal(order.recipientPhone, placed.order.recipientPhone);
    assert.equal(order.totalIqd, order.subtotalIqd + order.deliveryFeeIqd);
    assert.deepEqual([order.items[0].productName, order.items[0].quantity], ["مصباح", 1]);
    assert.ok(!("storeId" in order.items[0]) && !("orderId" in order.items[0]));
    assert.deepEqual(Object.keys(order.statusEvents[0]).sort(), [
      "createdAt",
      "fromStatus",
      "toStatus",
    ]);
  }
  assert.deepEqual(Object.keys(read.order).sort(), Object.keys(placed.order).sort());

  // 2. The first try is told «deadlock»; a sequence remembers it past the rolled-back try.
  const move = async (toStatus) => {
    const { version } = await prisma.storeOrder.findUniqueOrThrow({
      where: { id: placed.order.id },
      select: { version: true },
    });
    const body = { toStatus, expectedVersion: version };
    return send("POST", `/orders/${placed.order.id}/status`, body);
  };
  for (const step of ["processing", "preparation", "out_for_delivery"]) await ok(move(step));
  await prisma.$executeRawUnsafe("DROP SEQUENCE IF EXISTS everyday_tries");
  await prisma.$executeRawUnsafe("CREATE SEQUENCE everyday_tries");
  await whileFailing(
    {
      table: "store_orders",
      event: "UPDATE",
      when: `NEW.id = '${placed.order.id}' AND NEW.status = 'completed'`,
      raise: `IF nextval('everyday_tries') = 1 THEN
        RAISE EXCEPTION 'deadlock detected' USING ERRCODE = '40P01'; END IF;`,
    },
    () => ok(move("completed"))
  );
  const entries = { orderId: placed.order.id, entryType: "order_completed" };
  assert.equal(await prisma.ledgerEntry.count({ where: entries }), 1, "and booked once");
  assert.equal(
    (await prisma.product.findUniqueOrThrow({ where: { id: lamp.id } })).stockQuantity,
    4
  );

  // 3.
  const { brand } = await ok(send("POST", "/brands", { name: "ماركة الاختبار" }), 201);
  const marketCategory = await prisma.marketCategory.findFirstOrThrow();
  const terms = {
    brandId: brand.id,
    marketCategoryId: marketCategory.id,
    compareAtPriceIqd: 30_000,
    condition: "used",
    tags: ["free_delivery"],
    isPreorder: true,
    preorderShipsBy: new Date(
      `${new Date(Date.now() + 20 * DAY).toISOString().slice(0, 10)}T00:00:00Z`
    ),
    preorderCap: 7,
    maxPerOrder: 2,
    instalmentsEligible: true,
    specs: [{ name: "المادة", value: "نحاس" }],
  };
  await prisma.product.update({ where: { id: lamp.id }, data: { ...terms, seoTitle: "عنوانه" } });
  await prisma.productAddon.createMany({
    data: [
      { storeId: a.id, productId: lamp.id, name: "تغليف", priceIqd: 2_000, sortOrder: 0 },
      { storeId: a.id, productId: lamp.id, name: "موقوفة", priceIqd: 1_000, isActive: false },
    ],
  });
  const { product: copy } = await ok(send("POST", `/catalog/products/${lamp.id}/duplicate`), 201);
  const copied = await prisma.product.findUniqueOrThrow({
    where: { id: copy.id },
    include: { addons: true, images: true },
  });
  for (const [field, value] of Object.entries(terms)) assert.deepEqual(copied[field], value, field);
  assert.deepEqual(
    copied.addons.map(({ name, priceIqd, storeId }) => [name, priceIqd, storeId]),
    [["تغليف", 2_000, a.id]]
  );
  assert.deepEqual(
    [copied.seoTitle, copied.images.length, copied.stockQuantity, copied.isActive],
    [null, 0, 0, false]
  );
  await prisma.product.update({
    where: { id: lamp.id },
    data: { isPreorder: false, preorderShipsBy: null, preorderCap: null },
  });

  // 4.
  const keeper = await hireInRole(request, base, {
    ...{ slug: a.slug, token: a.token, testId },
    ...{ tag: "keeper", roleCode: "store_manager" },
  });
  for (const permissionCode of ["inventory.update", "catalog.products.create"])
    await prisma.staffMembershipPermissionOverride.create({
      data: { membershipId: keeper.id, permissionCode, effect: "deny" },
    });
  const option = (sku, stockQuantity) =>
    send(
      "POST",
      `/catalog/products/${lamp.id}/variants`,
      { sku: `${testId}-${sku}`, name: sku, priceIqd: 20_000, stockQuantity },
      keeper.token
    );
  const table = (stockQuantity) =>
    send(
      "PUT",
      `/catalog/products/${lamp.id}/options`,
      { combinations: [{ size: "كبير", priceIqd: 20_000, stockQuantity }] },
      keeper.token
    );
  for (const refused of [await option("full", 5), await table(5)]) {
    assert.deepEqual(
      [refused.status, refused.payload.error.code],
      [403, "STAFF_PERMISSION_DENIED"],
      JSON.stringify(refused.payload)
    );
    assert.match(refused.payload.error.message, /تحديث المخزون/);
  }
  await ok(option("empty", 0), 201);
  await ok(table(0));

  // 5.
  const rows = Array.from({ length: 201 }, (_, at) => String(at).padStart(3, "0"));
  await prisma.product.createMany({
    data: rows.map((at) => ({
      ...{ storeId: a.id, sku: `${testId}-many-${at}` },
      ...{ name: `سجادة ${at}`, priceIqd: 1_000 },
    })),
  });
  await prisma.customer.createMany({
    data: rows.map((at) => ({
      ...{ storeId: a.id, fullName: `سعاد ${at}`, passwordHash: "x" },
      email: `${testId}.${at}@codiq.test`,
    })),
  });
  const words = encodeURIComponent;
  const many = await ok(send("GET", `/catalog/products?limit=10&q=${words("سجادة")}`));
  assert.deepEqual([many.products.length, many.searchCapped], [10, true]);
  const one = await ok(send("GET", `/catalog/products?limit=10&q=${words("سجادة 001")}`));
  assert.equal(one.searchCapped, one.products.length > 200);
  assert.equal((await ok(send("GET", "/catalog/products?limit=10"))).searchCapped, false);
  const people = await ok(send("GET", `/customers?limit=10&q=${words("سعاد")}`));
  assert.deepEqual([people.customers.length, people.searchCapped], [10, true]);
  const nobody = await ok(send("GET", `/customers?limit=10&q=${words("لا أحد كهذا")}`));
  assert.deepEqual([nobody.customers.length, nobody.searchCapped], [0, false]);

  // 6.
  const heic = Buffer.concat([
    Buffer.from([0, 0, 0, 24]),
    Buffer.from("ftypheic"),
    Buffer.alloc(40),
  ]);
  const upload = async (bytes, name, type) => {
    const form = new FormData();
    form.append("images", new Blob([bytes], { type }), name);
    const answer = await fetch(`${base}${of(`/catalog/products/${lamp.id}/images`)}`, {
      ...{ method: "POST", body: form },
      headers: { origin: base, authorization: `Bearer ${a.token}` },
    });
    return { status: answer.status, error: (await answer.json()).error };
  };
  for (const [name, type] of [
    ["IMG_1.HEIC", "image/heic"],
    ["IMG_2.heic", "application/octet-stream"],
    ["IMG_3.jpg", "image/jpeg"],
  ]) {
    const { status, error } = await upload(heic, name, type);
    assert.deepEqual([status, error.code], [422, "INVALID_PRODUCT_IMAGE"], name);
    assert.match(error.message, /كاميرا الآيفون.*JPEG/, `${name} says why, and what to do`);
  }
  const words2 = (await upload(TINY_PNG, "note.gif", "image/gif")).error.message;
  assert.match(words2, /JPEG أو PNG أو WebP/);

  // 7.
  const trashed = [];
  for (const name of ["عالق", "يذهب"]) trashed.push(await addProduct(a, { name }));
  for (const { id } of trashed) await ok(send("DELETE", `/catalog/products/${id}`));
  const later = { now: new Date(Date.now() + 31 * DAY) };
  await whileFailing(
    {
      table: "products",
      event: "DELETE",
      when: `OLD.id = '${trashed[0].id}'`,
      raise: "RAISE EXCEPTION 'everyday: this row will not go';",
    },
    () => purgeExpiredSoftDeletes(later)
  );
  const left = await prisma.product.findMany({
    where: { id: { in: trashed.map(({ id }) => id) } },
    select: { id: true, purgeBlockedAt: true },
  });
  assert.deepEqual(left, [{ id: trashed[0].id, purgeBlockedAt: null }], "only the stuck one stays");
  await purgeExpiredSoftDeletes(later);
  assert.equal(
    await prisma.product.count({ where: { id: trashed[0].id } }),
    0,
    "and goes next time"
  );

  // 8. A page of the job is 200 rows: 200 that fail, and one behind them that must still end.
  const plan = await prisma.plan.findFirstOrThrow({
    where: { isActive: true, code: { not: "free" } },
  });
  const merchants = await prisma.merchant.createManyAndReturn({
    data: Array.from({ length: 201 }, (_, at) => ({
      ...{ ownerName: "مجرّب", businessName: `تجربة ${at}` },
      ...{ email: `${testId}.trial${at}@codiq.test`, phone: null, passwordHash: "x" },
    })),
    select: { id: true },
  });
  const ids = merchants.map(({ id }) => id);
  await prisma.merchantSubscription.deleteMany({ where: { merchantId: { in: ids } } });
  await prisma.merchantSubscription.createMany({
    data: ids.map((merchantId) => ({
      ...{ merchantId, planId: plan.id, status: "active" },
      ...{ startedAt: new Date(Date.now() - 9 * DAY), endsAt: new Date(Date.now() - 2 * DAY) },
    })),
  });
  const subscriptions = await prisma.merchantSubscription.findMany({
    where: { status: "active", endsAt: { not: null, lte: new Date() } },
    orderBy: { id: "asc" },
    select: { id: true, merchantId: true },
  });
  const last = subscriptions.at(-1);
  let tries = 0;
  const ended = await whileFailing(
    {
      table: "merchant_subscriptions",
      event: "UPDATE",
      when: `NEW.status = 'expired' AND NEW.id <> '${last.id}'`,
      raise: "RAISE EXCEPTION 'everyday: this trial will not end';",
    },
    () => {
      const stop = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("the job reads the same page again and again")), 20_000)
      );
      tries += 1;
      return Promise.race([expireLapsedTrials(), stop]);
    }
  );
  assert.deepEqual([tries, ended.expired, ended.movedToFree], [1, subscriptions.length, 1]);

  // 9.
  await traffic.flushVisits();
  await prisma.storeVisitDaily.deleteMany({ where: { storeId: a.id } });
  const counted = () =>
    prisma.storeVisitDaily.aggregate({
      where: { storeId: a.id },
      _sum: { visits: true },
    });
  const visit = { day: traffic.baghdadDay(), newVisitor: true, productId: lamp.id };
  await traffic.recordVisit(a.id, visit);
  await whileFailing(
    {
      table: "product_views_daily",
      event: "INSERT",
      when: `NEW.product_id = '${lamp.id}'`,
      raise: "RAISE EXCEPTION 'everyday: the views are not written';",
    },
    () => assert.rejects(traffic.flushVisits())
  );
  assert.equal((await counted())._sum.visits, null, "neither was written");
  await traffic.flushVisits();
  assert.equal((await counted())._sum.visits, 1, "and one visit is one visit");

  console.log(JSON.stringify({ suite: "everyday-fixes", status: "passed" }));
} finally {
  for (const [name, table] of broken) {
    await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS ${name} ON ${table}`);
    await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${name}()`);
  }
  await prisma.$executeRawUnsafe("DROP SEQUENCE IF EXISTS everyday_tries");
  const mine = { merchant: { email: { startsWith: testId } } };
  await prisma.merchantSubscription.deleteMany({ where: mine }).catch(() => undefined);
  server.close();
  await prisma.$disconnect();
}
