/**
 * Platform review 3, part 4 — the store-side backend. One section per finding (rows ٣٦–٤٩ in
 * docs/review/platform-review-3-bugs.md); each was seen failing before its fix.
 *
 * Run: pnpm backend:review
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { ownStaffPassword } from "./helpers/own-staff-password.ts";

const testId = `bkrev-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);

const { createApp } = await import("../src/http/app.ts");
const { prisma } = await import("../src/db/prisma.ts");
const { publicProducts } = await import("../src/services/storefront.service.ts");
const { bulkTransitionOrderStatus } = await import("../src/services/order-bulk.service.ts");
const { orderTransitionNote } = await import("../src/services/order-lifecycle.service.ts");
const { requestReturn, withdrawReturnRequest } =
  await import("../src/services/return-request.service.ts");
const { createCoupon, updateCoupon } = await import("../src/services/coupon-admin.service.ts");
const { touchSession } = await import("../src/services/session.service.ts");
const { merchantUsage } = await import("../src/services/entitlement/usage.ts");
const { marketStorePage } = await import("../src/modules/market-stores/directory.service.ts");
await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

const app = createApp();
const server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const summary = {};

/** The status and error code of a service call that is expected to throw. */
async function outcome(call) {
  try {
    await call();
    return "ok";
  } catch (error) {
    return error?.code && error?.status ? `${error.status} ${error.code}` : `crash ${error}`;
  }
}

try {
  const merchant = await registerMerchantDirect({
    ownerName: "صاحب المتجر",
    businessName: "متجر المراجعة",
    phone: `+96476${suffix}`,
    email: `${testId}.merchant@codiq.test`,
    password: "ReviewMerchant!2026",
  });
  assert.equal(merchant.status, 201, JSON.stringify(merchant.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: merchant.payload.account.id,
      name: "متجر المراجعة",
      slug: `${testId}-s`,
      defaultSubdomain: `${testId}-s`,
    },
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = (sku, name, extra = {}) =>
    prisma.product.create({
      data: {
        storeId: store.id,
        sku,
        name,
        priceIqd: 10000,
        stockQuantity: 50,
        lowStockThreshold: 0,
        ...extra,
      },
    });
  const perfume = await product("REV-1", "عطر المراجعة");
  const slug = store.slug;
  const address = (line) => ({
    recipientName: "ضيف المراجعة",
    fullAddress: line,
    city: "بغداد",
    governorate: "Baghdad",
    phoneContact: "07798765432",
  });
  const guestOrder = async (shopper, key, body = {}) => {
    const { cart } = (await shopper.request(`/store/${slug}/cart`)).payload;
    return shopper.request(`/store/${slug}/checkout/guest`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-${key}` },
      body: {
        cartVersion: cart.version,
        fullName: "ضيف المراجعة",
        phone: "07798765432",
        address: address("حي المراجعة، دار ١"),
        paymentMethodCode: "cod",
        ...body,
      },
    });
  };
  const addToCart = (shopper, quantity) =>
    shopper.request(`/store/${slug}/cart/items`, {
      method: "POST",
      body: { productId: perfume.id, quantity },
    });

  // ── ٣٦. a returning guest whose checkout fails keeps his cart, and it does not leak ──────
  const firstVisit = cookieBrowser(base);
  await addToCart(firstVisit, 1);
  const opened = await guestOrder(firstVisit, "first");
  assert.equal(opened.status, 201, JSON.stringify(opened.payload));
  const shadowId = opened.payload.account.id;
  const returning = cookieBrowser(base);
  await addToCart(returning, 2);
  const refused = await guestOrder(returning, "bad-coupon", { couponCode: "NO-SUCH-CODE" });
  assert.ok(refused.status >= 400 && refused.status < 500, JSON.stringify(refused.payload));
  const kept = await returning.request(`/store/${slug}/cart`);
  assert.deepEqual(
    (kept.payload.cart?.items ?? []).map((item) => item.quantity),
    [2],
    "٣٦: the cart he was looking at is still his after the refusal"
  );
  const shadowCart = await prisma.cartItem.count({
    where: { cart: { customerId: shadowId, status: "active" } },
  });
  assert.equal(shadowCart, 0, "٣٦: nothing was left behind on the shared guest row");
  const retried = await guestOrder(returning, "after-fix");
  assert.equal(retried.status, 201, JSON.stringify(retried.payload));
  assert.equal(retried.payload.order.totalIqd, 2 * 10000 + 3000, "٣٦: exactly what he had");
  const later = cookieBrowser(base);
  await addToCart(later, 1);
  const next = await guestOrder(later, "next");
  assert.equal(next.status, 201, JSON.stringify(next.payload));
  assert.equal(next.payload.order.totalIqd, 10000 + 3000, "٣٦: his next order holds no leftovers");
  summary.returningGuest = "cart kept, nothing leaked";

  // ── ٣٧. a search inside a category pages to the end ─────────────────────────────────────
  const shirts = await prisma.productCategory.create({
    data: { storeId: store.id, name: "قمصان", normalizedName: `قمصان-${testId}` },
  });
  for (let index = 0; index < 12; index += 1) await product(`REV-OUT-${index}`, `قميص ${index}`);
  for (let index = 0; index < 4; index += 1)
    await product(`REV-IN-${index}`, `قميص قطني طويل الأكمام ${index}`, {
      categoryId: shirts.id,
    });
  const found = [];
  let cursor;
  for (let page = 0; page < 10; page += 1) {
    const result = await publicProducts(store.id, 2, cursor, shirts.id, "قميص");
    found.push(...result.products.map((row) => row.id));
    cursor = result.nextCursor;
    if (!cursor) break;
  }
  assert.equal(found.length, 4, `٣٧: all four shirts in the category, got ${found.length}`);
  assert.equal(new Set(found).size, 4, "٣٧: no shirt twice");
  summary.categorySearch = found.length;

  // ── ٣٨. a crash on one order of a bulk move is that order's failure, not the batch's ─────
  const orders = [retried.payload.order, next.payload.order];
  const actor = { kind: "merchant", id: merchant.payload.account.id };
  const move = (toStatus, list = orders) =>
    bulkTransitionOrderStatus(store.id, actor, {
      toStatus,
      orders: list.map((order) => ({ orderId: order.id })),
    });
  for (const status of ["processing", "preparation", "out_for_delivery"]) await move(status);
  const trigger = `${testId.replace(/-/g, "_")}_boom`;
  await prisma.$executeRawUnsafe(
    `CREATE FUNCTION ${trigger}() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$ LANGUAGE plpgsql`
  );
  await prisma.$executeRawUnsafe(
    `CREATE TRIGGER ${trigger} BEFORE UPDATE ON store_orders FOR EACH ROW ` +
      `WHEN (NEW.id = '${next.payload.order.id}') EXECUTE FUNCTION ${trigger}()`
  );
  let bulk;
  try {
    bulk = await move("completed");
  } catch (error) {
    bulk = { crashed: String(error) };
  } finally {
    await prisma.$executeRawUnsafe(`DROP TRIGGER ${trigger} ON store_orders`);
    await prisma.$executeRawUnsafe(`DROP FUNCTION ${trigger}()`);
  }
  assert.deepEqual(
    bulk.results?.map((row) => [row.ok, row.code]),
    [
      [true, "OK"],
      [false, "INTERNAL_ERROR"],
    ],
    `٣٨: the first order is reported moved and the second failed — ${JSON.stringify(bulk)}`
  );
  summary.bulk = "per-order failure";

  // ── ٣٩. a checkout address past the book's limit is used, not saved ──────────────────────
  await prisma.customerAddress.deleteMany({ where: { customerId: shadowId } });
  await prisma.customerAddress.createMany({
    data: Array.from({ length: 20 }, (_, index) => ({
      storeId: store.id,
      customerId: shadowId,
      recipientName: "ضيف المراجعة",
      fullAddress: `عنوان محفوظ ${index}`,
      city: "بغداد",
      governorate: "Baghdad",
      phoneContactNormalized: "+9647798765432",
    })),
  });
  const full = cookieBrowser(base);
  await addToCart(full, 1);
  const overLimit = await guestOrder(full, "address-21", { address: address("عنوان جديد ٢١") });
  assert.equal(overLimit.status, 201, JSON.stringify(overLimit.payload));
  assert.equal(overLimit.payload.order.shippingAddressLine1, "عنوان جديد ٢١");
  assert.equal(
    await prisma.customerAddress.count({ where: { customerId: shadowId } }),
    20,
    "٣٩: the book stays at its limit"
  );
  summary.addressLimit = 20;

  // ── ٤٠. two return requests at once: one is made, the other is told so ───────────────────
  const returnable = retried.payload.order.id;
  const seen = new Set();
  for (let round = 0; round < 6; round += 1) {
    const answers = await Promise.all(
      [1, 2].map(() =>
        outcome(() => requestReturn(store.id, shadowId, returnable, { reason: "مقاس غير مناسب" }))
      )
    );
    for (const answer of answers) seen.add(answer);
    assert.deepEqual(
      answers.sort(),
      ["409 RETURN_ALREADY_REQUESTED", "ok"],
      `٤٠: round ${round} — ${answers.join(" / ")}`
    );
    const open = await prisma.returnRequest.findFirstOrThrow({
      where: { orderId: returnable, status: "requested" },
    });
    await withdrawReturnRequest(store.id, shadowId, open.id);
  }
  summary.returnRace = [...seen];

  // ── ٤١. an empty coupon code is a validation error, not «already exists» ────────────────
  const coupon = await createCoupon(store.id, {
    code: `REV${suffix}`,
    kind: "percent",
    percentOff: 10,
  });
  assert.equal(
    await outcome(() => updateCoupon(store.id, coupon.id, { code: "" })),
    "422 INVALID_INPUT",
    "٤١"
  );
  summary.couponCode = "422";

  // ── ٤٢. a blank note is no note; an explicit null is no note ────────────────────────────
  assert.equal(orderTransitionNote("   "), null, "٤٢: spaces only");
  assert.equal(orderTransitionNote(null), null, "٤٢: null");
  assert.equal(orderTransitionNote("  جاهز  "), "جاهز");
  summary.note = "null";

  // ── ٤٣. a client that sends no User-Agent is stamped once a minute, not on every request ─
  const merchantId = merchant.payload.account.id;
  const signedIn = await prisma.merchantSession.create({
    data: {
      merchantId,
      storeId: store.id,
      tokenHash: `${testId}-touch`,
      expiresAt: new Date(Date.now() + 3_600_000),
      lastSeenAt: new Date(),
    },
  });
  const claims = { identityKind: "merchant", subjectId: merchantId, sessionId: signedIn.id };
  const bare = { header: () => undefined };
  const stampAt = async (at) => {
    touchSession(claims, bare, at);
    await new Promise((resolve) => setTimeout(resolve, 300));
    return (await prisma.merchantSession.findUniqueOrThrow({ where: { id: signedIn.id } }))
      .lastSeenAt;
  };
  const first = await stampAt(new Date(Date.now() + 120_000));
  const second = await stampAt(new Date(Date.now() + 125_000));
  assert.equal(second.valueOf(), first.valueOf(), "٤٣: five seconds later is not a new write");
  summary.bareTouch = "throttled";

  // ── ٤٧. the month of the order quota is Baghdad's month ─────────────────────────────────
  const baghdadNow = new Date(Date.now() + 3 * 3_600_000);
  const baghdadMonthStart =
    Date.UTC(baghdadNow.getUTCFullYear(), baghdadNow.getUTCMonth(), 1) - 3 * 3_600_000;
  const countedBefore = (await merchantUsage(prisma, merchantId)).max_monthly_orders;
  await prisma.storeOrder.update({
    where: { id: retried.payload.order.id },
    data: { createdAt: new Date(baghdadMonthStart + 30 * 60_000) },
  });
  assert.equal(
    (await merchantUsage(prisma, merchantId)).max_monthly_orders,
    countedBefore,
    "٤٧: an order at 00:30 Baghdad on the 1st is this month's"
  );
  summary.quotaMonth = "baghdad";

  // ── ٤٨. a staff member who runs the team cannot bring back a manager the merchant removed ─
  const call = async (path, { token, method = "GET", body } = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        origin: base,
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  const merchantLogin = await call("/auth/merchant/login", {
    method: "POST",
    body: { identifier: `${testId}.merchant@codiq.test`, password: "ReviewMerchant!2026" },
  });
  assert.equal(merchantLogin.status, 200, JSON.stringify(merchantLogin.body));
  const owner = merchantLogin.body.accessToken;
  const team = `/merchant/stores/${slug}/team`;
  const hire = async (who, roleCode) => {
    const made = await call(team, {
      token: owner,
      method: "POST",
      body: {
        email: `${testId}.${who}@codiq.test`,
        displayName: who,
        temporaryPassword: "ReviewStaff!2026",
        roleCode,
      },
    });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    return made.body.membership.id;
  };
  const manager = await hire("manager", "store_manager");
  const clerk = await hire("clerk", "store_staff");
  const allowed = await call(`${team}/${clerk}/overrides`, {
    token: owner,
    method: "PUT",
    body: {
      overrides: ["team.manage", "catalog.trash.restore"].map((permissionCode) => ({
        permissionCode,
        effect: "allow",
      })),
    },
  });
  assert.equal(allowed.status, 200, JSON.stringify(allowed.body));
  const removed = await call(`${team}/${manager}`, { token: owner, method: "DELETE" });
  assert.equal(removed.status, 200, JSON.stringify(removed.body));
  await ownStaffPassword(base, slug, `${testId}.clerk@codiq.test`, "ReviewStaff!2026");
  const clerkLogin = await call(`/auth/staff/stores/${slug}/login`, {
    method: "POST",
    body: { email: `${testId}.clerk@codiq.test`, password: "ReviewStaff!2026" },
  });
  assert.equal(clerkLogin.status, 200, JSON.stringify(clerkLogin.body));
  const clerkToken = clerkLogin.body.accessToken;
  const restoreAnswers = [
    await call(`/merchant/stores/${slug}/trash/staff_membership/${manager}/restore`, {
      token: clerkToken,
      method: "POST",
      body: {},
    }),
    await call(`${team}/${manager}/restore`, { token: clerkToken, method: "POST" }),
  ].map((answer) => `${answer.status} ${answer.body?.error?.code ?? "ok"}`);
  assert.deepEqual(
    restoreAnswers,
    ["403 MEMBERSHIP_OUTRANKS_YOU", "403 MEMBERSHIP_OUTRANKS_YOU"],
    "٤٨: neither door brings the manager back"
  );
  assert.ok(
    await prisma.storeStaffMembership.findFirst({
      where: { id: manager, deletedAt: { not: null } },
    }),
    "٤٨: the manager is still removed"
  );
  summary.restoreOutranking = restoreAnswers[0];

  // ── ٤٩. the market's store page says a store's maintenance window has closed it ──────────
  await prisma.merchant.update({
    where: { id: merchantId },
    data: { isActive: true, approvalStatus: "approved" },
  });
  await prisma.store.update({
    where: { id: store.id },
    data: { marketStatus: "listed", marketStatusAt: new Date(), marketListedAt: new Date() },
  });
  assert.equal((await marketStorePage(slug)).store.closedForOrders, null, "٤٩: open before");
  const window = await prisma.maintenanceWindow.create({
    data: {
      scope: "store",
      storeId: store.id,
      startsAt: new Date(Date.now() - 60_000),
      endsAt: new Date(Date.now() + 3_600_000),
      messageAr: "صيانة المراجعة حتى المساء",
      createdByKind: "platform_owner",
      createdById: merchantId,
    },
  });
  const duringWindow = (await marketStorePage(slug)).store.closedForOrders;
  await prisma.maintenanceWindow.delete({ where: { id: window.id } });
  assert.equal(duringWindow, "صيانة المراجعة حتى المساء", "٤٩: the page says what checkout says");
  summary.marketWindow = "closed";

  console.log(JSON.stringify({ suite: "backend-review", status: "passed", summary }));
} finally {
  server.close();
  await prisma.$disconnect();
}
