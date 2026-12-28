/**
 * ق-503, ق-504 — the plans' limits, and the warning before a store stops taking orders.
 *
 *   1. THE LADDER: 9, 300, 1,500 and 3,000 orders a month, and a year for nine months' price;
 *   2. AT 80% of the month's orders the merchant's dashboard says so and one mail goes to him; on
 *      reaching the limit, another of each. Two passes, or two workers, send each mail once;
 *   3. WHAT COUNTS is what the limit counts: not a till sale, not an exchange (ق-437), not a cancelled or refused order, not
 *      last month's; and every store he has is counted together;
 *   4. a larger plan ends the warning at once and has its own two mails; the platform's ceiling
 *      is a limit like the plan's; the next month starts empty;
 *   5. THE MAIL says the numbers, what happens at the limit and the plan that takes more, in its
 *      layout and in plain words alike, and a store's name cannot write into the page;
 *   6. an employee is not told the count of all the merchant's stores.
 */
import assert from "node:assert/strict";
import { startTestApi } from "./helpers/json-app.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { planChange } from "./helpers/plan-change.ts";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { hireOrderStaff } from "./helpers/order-staff.mjs";

const testId = `order-limit-${Date.now()}`;
const digits = String(Date.now()).slice(-7);
process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
process.env.CODIQ_PUBLIC_BASE_URL = "https://codiq.example";
const { server, base, request, prisma } = await startTestApi(
  "order-limit-test-secret-only-not-for-production"
);
const { FakeNotificationProvider } = await import("./helpers/fake-notification-provider.ts");
const { queueOrderLimitMails } = await import("../src/services/entitlement/order-limit.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
const { processOutboxBatch } = await import("../src/notifications/outbox/batch.ts");

const { UNLIMITED } = await import("../../shared/plans/limits.ts");

const CAP = "config.orders.monthly_max";
try {
  // ── 1. the ladder ──────────────────────────────────────────────────────────
  const { plans } = (await request("/public/plans")).payload;
  const sold = (code) => plans.find((plan) => plan.code === code);
  const ladder = ["free", "growth", "pro", "custom"].map(sold);
  assert.deepEqual(
    ladder.map((plan) => plan.limits.max_monthly_orders),
    [30, 1600, UNLIMITED, UNLIMITED]
  );
  assert.deepEqual(
    ladder.map((plan) => plan.annualPriceIqd),
    [0, 360_000, 680_000, 1_200_000]
  );
  assert.deepEqual(
    ladder.map((plan) => plan.isRecommended),
    [false, true, false, false]
  );
  const include = { features: true, versions: true };
  // What is on sale: `renewal-terms` leaves its own plans behind, off the prices.
  for (const plan of await prisma.plan.findMany({ where: { isActive: true }, include })) {
    const newest = plan.versions.sort((a, b) => b.version - a.version)[0];
    const now = Object.fromEntries(plan.features.map((row) => [row.featureCode, row.limitValue]));
    assert.deepEqual(newest.limits, now, `${plan.code}: the newest version is what is sold`);
  }

  // ── the merchants ──────────────────────────────────────────────────────────
  const owner = await platformOwnerToken(request, testId);
  let n = 0;
  const merchant = async (planCode) => {
    n += 1;
    const store = await merchantWithOneStore(request, prisma, {
      testId,
      tag: `m${n}`,
      phone: `+96477${digits}${n}`,
      password: "OrderLimit!2026",
    });
    const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
    const moveTo = async (code) => {
      const body = await planChange(prisma, merchantId, { planCode: code, paymentReceived: true });
      const at = `/platform/merchants/${merchantId}/subscription`;
      const moved = await request(at, { method: "PUT", token: owner, body });
      assert.equal(moved.status, 200, JSON.stringify(moved.payload));
    };
    await moveTo(planCode);
    let seq = 0;
    const orders = (count, fields = {}) =>
      prisma.storeOrder.createMany({
        data: Array.from({ length: count }, () => ({
          storeId: store.id,
          orderNumber: `${fields.storeId ? "B" : "A"}-${(seq += 1)}`,
          customerName: "زبون",
          subtotalIqd: 5000,
          totalIqd: 5000,
          source: "storefront",
          status: "new",
          ...fields,
        })),
      });
    const notice = async (token = store.token) => {
      const at = `/merchant/stores/${store.slug}/availability/notices`;
      const answer = await request(at, { token });
      assert.equal(answer.status, 200, JSON.stringify(answer.payload));
      return answer.payload.orderLimit;
    };
    const mails = async () =>
      prisma.notificationOutbox.findMany({
        where: {
          eventType: { startsWith: "subscription.orders_" },
          payload: { path: ["merchantId"], equals: merchantId },
        },
        orderBy: { createdAt: "asc" },
      });
    return { ...store, merchantId, moveTo, orders, notice, mails };
  };
  const levels = async (who) => (await who.mails()).map((row) => row.eventType.split("_").pop());

  // ── 2, 3. eighty in the hundred, and the limit ─────────────────────────────
  const shop = await merchant("growth");
  const second = await prisma.store.create({
    data: {
      merchantId: shop.merchantId,
      name: "الفرع الثاني",
      slug: `${testId}-second`,
      defaultSubdomain: `${testId}-second`,
    },
  });
  await shop.orders(1240);
  await shop.orders(39, { storeId: second.id });
  await shop.orders(20, { source: "pos" });
  await shop.orders(20, { source: "exchange" });
  await shop.orders(20, { status: "cancelled" });
  await shop.orders(20, { status: "rejected" });
  await shop.orders(20, { createdAt: new Date(Date.now() - 40 * 86_400_000) });
  await queueOrderLimitMails();
  assert.equal(await shop.notice(), null, "1279 of 1600 is not 80%");
  assert.deepEqual(await levels(shop), []);

  await shop.orders(1);
  const next = { code: "pro", name: "باقة 85", orders: UNLIMITED, monthlyPriceIqd: 85_000 };
  const near = { level: "near", used: 1280, limit: 1600, planName: "باقة 45", next };
  assert.deepEqual(await shop.notice(), near);
  await Promise.all([queueOrderLimitMails(), queueOrderLimitMails()]);
  await shop.orders(30);
  await queueOrderLimitMails();
  assert.deepEqual(await levels(shop), ["near"], "one mail at 80%, however often it is looked at");

  await shop.orders(290);
  assert.deepEqual(await shop.notice(), { ...near, level: "reached", used: 1600 });
  await queueOrderLimitMails();
  await queueOrderLimitMails();
  assert.deepEqual(await levels(shop), ["near", "reached"]);

  // ── 6. the count of all his stores is the merchant's ───────────────────────
  const staff = await hireOrderStaff(request, base, { ...shop, testId });
  assert.equal(await shop.notice(staff), null);

  // ── 4. a larger plan, the platform's ceiling, the month after ──────────────
  await shop.moveTo("pro");
  assert.equal(await shop.notice(), null, "a larger plan opens the store at once");
  await prisma.platformSetting.create({ data: { key: CAP, value: "1700" } });
  assert.deepEqual(await shop.notice(), {
    ...{ level: "near", used: 1600, limit: 1700, planName: "باقة 85", next: null },
  });
  await queueOrderLimitMails();
  assert.deepEqual(await levels(shop), ["near", "reached", "near"], "another limit, its own mails");
  await prisma.platformSetting.delete({ where: { key: CAP } });

  const single = await merchant("growth");
  await prisma.store.update({
    where: { id: single.id },
    data: { name: `نسمة <b>"&` },
  });
  await single.orders(1280);
  await queueOrderLimitMails(new Date(Date.now() + 32 * 86_400_000));
  assert.deepEqual(await levels(single), [], "the next month starts empty");

  // ── 5. the mail ────────────────────────────────────────────────────────────
  await queueOrderLimitMails();
  const [row] = await single.mails();
  assert.equal(row.recipient, `${testId}.m2@codiq.test`);
  const mail = renderMessage(row);
  assert.equal(mail.subject, `وصل متجر نسمة <b>"& إلى ٨٠٪ من طلبات الشهر`);
  const page = "https://codiq.example/merchant/dashboard/settings/subscription";
  const lines = [
    "استقبل متجرك ١٬٢٨٠ طلباً من ١٬٦٠٠ في هذا الشهر على باقة 45.",
    "عند ١٬٦٠٠ طلب يتوقف المتجر عن استقبال طلبات جديدة حتى أول الشهر القادم. " +
      "وطلباتك التي وصلت تبقى كما هي.",
    "باقة 85 تستقبل طلبات بلا حد في الشهر بسعر ٨٥٬٠٠٠ د.ع.",
    "تصلك هذه الرسالة مرة عند ٨٠٪ ومرة عند الوصول إلى الحد.",
  ];
  assert.deepEqual(mail.body.split("\n\n"), [
    ...lines.slice(0, 3),
    `ارفع باقتك: ${page}`,
    lines[3],
  ]);
  const words = mail.html.replace(/<[^>]+>/g, "");
  for (const line of lines) assert.ok(words.includes(line), line);
  assert.ok(
    mail.html.includes(`href="${page}"`) && mail.html.includes("<b>١٬٢٨٠ طلباً من ١٬٦٠٠</b>")
  );
  assert.ok(mail.html.includes("https://codiq.example/codiq-mail-logo.png"));

  const [, reached] = await shop.mails();
  const full = renderMessage(reached);
  assert.equal(full.subject, "وصلت متاجرك إلى حد طلبات الشهر");
  assert.match(full.body, /^استقبلت متاجرك ١٬٦٠٠ طلب في هذا الشهر، وحد باقة 45 ١٬٦٠٠\./);
  assert.match(full.body, /لا تستقبل طلبات جديدة الآن\. تعود وحدها أول الشهر القادم، أو حال/);
  const quoted = renderMessage({ ...row, payload: { ...row.payload, planName: "<i>x</i>" } });
  assert.ok(!quoted.html.includes("<i>x</i>"), "a name is words, not the page");

  const provider = new FakeNotificationProvider();
  await processOutboxBatch(provider, { batchSize: 50 });
  const went = provider.sent.find(
    (sent) => sent.to === row.recipient && sent.subject === mail.subject
  );
  assert.equal(went.html, mail.html, "the layout goes with the plain words");
  console.log(JSON.stringify({ suite: "order-limit", status: "passed" }));
} finally {
  await prisma.platformSetting.deleteMany({ where: { key: CAP } });
  await prisma.$disconnect();
  server.close();
}
