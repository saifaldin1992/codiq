/**
 * ق-560 — the till's sales in a month, over HTTP and against the database:
 *
 *   1. the free plan has 90 for all his stores together, and the plans above it have no limit;
 *   2. HE IS TOLD at 70 and at 85, on his dashboard and in one mail each. An employee is not;
 *   3. the 91st sale of the same day is written. The day after, a new one is refused with the plan
 *      whose till has no limit, and nothing of it is kept. A sale already written answers again;
 *   4. RETURNS and THE CLOSING OF THE DAY go on after the limit;
 *   5. A TILL THAT WAS CUT OFF sold 95: every one of them is written when it is back;
 *   6. «باقة 45» sells at once and without a limit; who moves down within the month begins at zero;
 *   7. the next month begins empty, and the platform's own ceiling is a limit like the plan's.
 *
 * Run: pnpm till-month:test
 */
import "./helpers/mid-month.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { startTestApi } from "./helpers/json-app.mjs";
import { hireOrderStaff } from "./helpers/order-staff.mjs";
import { planMerchants } from "./helpers/plan-merchants.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

const testId = `till-month-${process.pid}`;
process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
process.env.CODIQ_PUBLIC_BASE_URL = "https://codiq.example";
const { server, base, request, prisma } = await startTestApi("till-month-test-secret-not-real");
const { queueTillMonthMails } = await import("../src/services/entitlement/till-month.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
const { UNLIMITED } = await import("../../shared/plans/limits.ts");

const CAP = "config.till.sales_monthly_max";
const HOUR = 3_600_000;

try {
  const owner = await platformOwnerToken(request, testId);
  const register = planMerchants(request, prisma, { testId, owner });

  /** A merchant on the free plan since before the month, with a paired till and goods to sell. */
  const shopkeeper = async () => {
    const shop = await register();
    await shop.moveTo("free");
    const held = { merchantId: shop.merchantId, status: "active" };
    await prisma.merchantSubscription.updateMany({ where: held, data: { countsFrom: null } });
    const { payload } = await shop.on("/pos/devices", "POST", { label: "كاشير الواجهة" });
    const deviceId = payload.device.id;
    const made = { storeId: shop.id, sku: "CUP", name: "كوب", priceIqd: 6000, isActive: true };
    const { variants } = await prisma.product.create({ data: made, include: { variants: true } });
    await prisma.productVariant.update({
      where: { id: variants[0].id },
      data: { stockQuantity: 1000 },
    });
    let number = 1000;
    const ticket = (more = {}) => ({
      ...{ deviceId, ticketId: randomUUID(), receiptNumber: (number += 1), totalIqd: 6000 },
      ...{ lines: [{ variantId: variants[0].id, quantity: 1, unitPriceIqd: 6000 }] },
      ...{ discountIqd: 0, deviceReportedAt: new Date().toISOString(), ...more },
    });
    const send = (body, kept = "") => shop.on(`/pos/tickets${kept}`, "POST", body);
    /** Sales written on another day, or in another store of his: past the till. */
    let row = 0;
    const sales = (count, more = {}) =>
      prisma.storeOrder.createMany({
        data: Array.from({ length: count }, () => ({
          ...{ storeId: shop.id, orderNumber: `T-${(row += 1)}`, customerName: "زبون الكاشير" },
          ...{ subtotalIqd: 6000, totalIqd: 6000, source: "pos", status: "completed" },
          ...{ soldAt: new Date(Date.now() - 24 * HOUR), ...more },
        })),
      });
    /** The day passes: every sale of the till is a day older. */
    const nextDay = () => prisma.$executeRaw`
      UPDATE store_orders SET sold_at = sold_at - interval '1 day'
       WHERE store_id = ${shop.id}::uuid AND source = 'pos'`;
    const month = async (token = shop.token) => {
      const at = `/merchant/stores/${shop.slug}/availability/notices`;
      const answer = await request(at, { token });
      assert.equal(answer.status, 200, JSON.stringify(answer.payload));
      return answer.payload.tillSales;
    };
    const mails = () =>
      prisma.notificationOutbox.findMany({
        where: {
          eventType: { startsWith: "subscription.sales_" },
          payload: { path: ["merchantId"], equals: shop.merchantId },
        },
        orderBy: { createdAt: "asc" },
      });
    const written = () => prisma.storeOrder.count({ where: { storeId: shop.id, source: "pos" } });
    return { ...shop, deviceId, ticket, send, sales, nextDay, month, mails, written };
  };
  const kinds = async (who) => (await who.mails()).map((mail) => mail.eventType.split("_").pop());

  // ── 1, 2. ninety for all his stores, told at 70 and at 85 ──────────────────
  const { plans } = (await request("/public/plans")).payload;
  const sold = plans.map((plan) => [plan.code, plan.limits.max_monthly_sales]);
  assert.deepEqual(
    ["free", "growth", "pro", "custom"].map((code) => Object.fromEntries(sold)[code]),
    [90, UNLIMITED, UNLIMITED, UNLIMITED]
  );
  const shop = await shopkeeper();
  const second = await prisma.store.create({
    data: {
      ...{ merchantId: shop.merchantId, name: "الفرع الثاني", slug: `${testId}-second` },
      defaultSubdomain: `${testId}-second`,
    },
  });
  await shop.sales(60);
  await shop.sales(9, { storeId: second.id });
  await shop.sales(20, { soldAt: new Date(Date.now() - 20 * 24 * HOUR) });
  await shop.sales(20, { source: "storefront", soldAt: null });
  await queueTillMonthMails();
  assert.equal(await shop.month(), null, "69 of 90, last month's and the store's orders apart");
  assert.deepEqual(await kinds(shop), []);

  assert.equal((await shop.send(shop.ticket())).status, 201);
  const next = { code: "growth", name: "باقة 45", limit: UNLIMITED, monthlyPriceIqd: 45_000 };
  const near = { level: "near", used: 70, limit: 90, planName: "المجانية", next };
  assert.deepEqual(await shop.month(), near);
  await Promise.all([queueTillMonthMails(), queueTillMonthMails()]);
  await shop.sales(14);
  await queueTillMonthMails();
  assert.deepEqual(await kinds(shop), ["near"], "one mail at 70, however often it is looked at");
  await shop.sales(1);
  assert.deepEqual(await shop.month(), { ...near, level: "last", used: 85 });
  await queueTillMonthMails();
  await queueTillMonthMails();
  assert.deepEqual(await kinds(shop), ["near", "last"]);
  const staff = await hireOrderStaff(request, base, { ...shop, testId });
  assert.equal(await shop.month(staff), null, "the count of all his stores is the merchant's");

  // ── 3. the day it fills, and the day after ─────────────────────────────────
  const today = [];
  for (let sale = 86; sale <= 91; sale += 1) {
    const body = shop.ticket();
    const reply = await shop.send(body);
    assert.equal(reply.status, 201, `sale ${sale}: ${JSON.stringify(reply.payload)}`);
    today.push({ body, order: reply.payload.order });
  }
  assert.deepEqual(await shop.month(), { ...near, level: "reached", used: 91 });
  await queueTillMonthMails();
  assert.deepEqual(await kinds(shop), ["near", "last"], "the limit itself has no mail");

  await shop.nextDay();
  assert.deepEqual(await shop.month(), { ...near, level: "closed", used: 91 });
  const till = (await shop.on("/pos/devices")).payload;
  const full = { closed: true, limit: 90, next: "باقة 45" };
  assert.deepEqual(till.month, full, "the till says so before a sale is begun");
  const [before, late] = [await shop.written(), shop.ticket()];
  const refused = await shop.send(late);
  assert.equal(refused.status, 409, JSON.stringify(refused.payload));
  assert.equal(refused.payload.error.code, "TILL_MONTH_FULL");
  assert.equal(
    refused.payload.error.message,
    "وصل الكاشير إلى حد الباقة المجانية: 90 بيعة في الشهر. يعود البيع أول الشهر القادم. " +
      "باقة 45 تفتحه الآن، والبيع فيها بلا حد."
  );
  assert.equal(await shop.written(), before);
  assert.equal(await prisma.posTicket.count({ where: { ticketId: late.ticketId } }), 0);
  const again = await shop.send(today[0].body);
  assert.equal(again.status, 200, "a sale already written answers with itself");
  assert.equal(again.payload.order.id, today[0].order.id);

  // ── 4. returns, and the closing of the day ─────────────────────────────────
  const { payload: found } = await shop.on("/pos/returns/recent");
  const sale = found.sales.find((one) => one.orderId === today[5].order.id);
  const back = await shop.on("/pos/returns", "POST", {
    ...{ returnId: randomUUID(), deviceId: shop.deviceId, orderId: sale.orderId },
    ...{ reason: "changed_mind", refundIqd: 6000 },
    lines: [{ itemId: sale.lines[0].itemId, quantity: 1, damaged: false }],
  });
  assert.equal(back.status, 201, JSON.stringify(back.payload));
  assert.equal((await shop.month()).used, 91, "a sale that came back was a sale");
  const { day } = (await shop.on(`/pos/day?deviceId=${shop.deviceId}`)).payload;
  const closed = await shop.on("/pos/day/close", "POST", {
    ...{ closeId: randomUUID(), deviceId: shop.deviceId, openingIqd: 0 },
    ...{ expectedIqd: day.salesIqd - day.refundsIqd },
    ...{ countedIqd: day.salesIqd - day.refundsIqd, takenIqd: 0, reason: "" },
  });
  assert.equal(closed.status, 201, JSON.stringify(closed.payload));

  // ── 5. the till that was cut off ───────────────────────────────────────────
  const far = await shopkeeper();
  const hoursAgo = (hours) => new Date(Date.now() - hours * HOUR).toISOString();
  for (let one = 0; one < 95; one += 1) {
    const reply = await far.send(far.ticket({ deviceReportedAt: hoursAgo(60) }), "?kept=1");
    assert.equal(reply.status, 201, `kept sale ${one + 1}: ${JSON.stringify(reply.payload)}`);
  }
  assert.equal(await far.written(), 95);
  assert.equal((await far.month()).used, 95);
  assert.equal((await far.send(far.ticket())).status, 409, "and a new one waits, like any");
  assert.equal((await far.send(far.ticket(), "?kept=yes")).status, 422);

  // ── 6. a larger plan, and a smaller one within the month ───────────────────
  await shop.moveTo("growth");
  assert.equal(await shop.month(), null);
  assert.equal((await shop.send(late)).status, 201, "the same sale, sent again, is written");
  await shop.sales(200);
  assert.equal((await shop.send(shop.ticket())).status, 201);
  await shop.moveTo("free");
  assert.equal(await shop.month(), null, "the smaller plan's month begins with it");
  assert.equal((await shop.send(shop.ticket())).status, 201);
  const usage = (await request("/merchant/subscription", { token: shop.token })).payload;
  const bar = usage.entitlements.find((one) => one.feature === "max_monthly_sales");
  assert.deepEqual([bar.used, bar.limit], [1, 90]);

  // ── 7. the month after, and the platform's ceiling ─────────────────────────
  const single = await shopkeeper();
  await single.sales(70);
  await queueTillMonthMails(new Date(Date.now() + 32 * 24 * HOUR));
  assert.deepEqual(await kinds(single), [], "the next month starts empty");
  await prisma.platformSetting.create({ data: { key: CAP, value: "60" } });
  assert.equal((await single.send(single.ticket())).status, 409);
  await prisma.platformSetting.delete({ where: { key: CAP } });
  assert.equal((await single.send(single.ticket())).status, 201);

  // ── the mail ───────────────────────────────────────────────────────────────
  const [seventy, last] = (await shop.mails()).map(renderMessage);
  assert.equal(seventy.subject, "بقيت للكاشير 20 بيعة في هذا الشهر");
  assert.equal(last.subject, "بقيت للكاشير 5 بيعات في هذا الشهر");
  const page = "https://codiq.example/merchant/dashboard/settings/subscription";
  assert.deepEqual(seventy.body.split("\n\n"), [
    "سجّل الكاشير 70 بيعة من 90 في هذا الشهر على الباقة المجانية.",
    "عند 90 بيعة يكمل الكاشير البيع حتى نهاية اليوم نفسه، ثم يتوقف البيع الجديد حتى " +
      "أول الشهر القادم. الإرجاع وإغلاق اليوم يعملان بعدها كما هما.",
    "باقة 45: كاشير بلا حد في الشهر، بسعر 45,000 د.ع.",
    `ارفع باقتك: ${page}`,
    "تصلك هذه الرسالة حين تبقى 20 بيعة، ثم حين تبقى 5 بيعات.",
  ]);
  console.log(JSON.stringify({ suite: "till-month", status: "passed" }));
} finally {
  await prisma.platformSetting.deleteMany({ where: { key: CAP } });
  await prisma.$disconnect();
  server.close();
}
