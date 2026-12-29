/**
 * Review batch 15 — what each notification says, held by the words its readers depend on.
 *
 * `renderMessage` turns an outbox row into the subject and body that go out. Every event type
 * sits ABOVE a fallback that renders anything unmatched as a LOW-STOCK ALERT, so a message
 * whose branch broke would reach a shopper dressed as a stock warning — and its branches had
 * no test of their own. This renders each one, both recipients where there are two, with and
 * without its optional parts (a coupon, a link, a date, a reply address).
 */
import assert from "node:assert/strict";

process.env.DATABASE_URL ??= "postgresql://unused@localhost:5432/unused"; // never connected
process.env.SESSION_JWT_SECRET ??= "render-test-secret-not-for-production";
process.env.CODIQ_ENCRYPTION_KEY ??= "render-test-encryption-root-not-a-secret-0123456789";
process.env.CODIQ_PUBLIC_BASE_URL = "https://codiq.test";
delete process.env.CODIQ_SUPPORT_EMAIL;
const { renderMessage } = await import("../src/notifications/outbox/render.ts");

const render = (eventType, payload, recipientKind = "customer") =>
  renderMessage({ eventType, recipientKind, payload });
const NOT_STOCK = (message, what) =>
  assert.doesNotMatch(message.subject, /مخزون منخفض/, `${what} is not a low-stock alert`);

// a new order: the merchant's copy names the customer, the customer's promises an update
const merchant = render(
  "order.created",
  { storeName: "متجر سارة", orderNumber: "SF-1", customerName: "علي", totalIqd: 45000 },
  "merchant"
);
assert.match(merchant.subject, /طلب جديد SF-1/);
assert.match(merchant.body, /الزبون: علي/);
const customer = render("order.created", {
  storeName: "متجر سارة",
  orderNumber: "SF-1",
  totalIqd: 45000,
});
assert.match(customer.subject, /تأكيد طلبك SF-1/);
assert.match(customer.body, /سنعلمك/);
assert.match(
  render("order.created", { orderNumber: "SF-2" }).body,
  /متجرك/,
  "no store name → «متجرك»"
);

// a status change, in the shopper's words, not the database's
const moved = render("order.status_changed", {
  orderNumber: "SF-1",
  fromStatus: "new",
  toStatus: "zz_unknown",
});
assert.doesNotMatch(moved.body, /\bnew\b/, "a known status reads in Arabic");
assert.match(moved.body, /zz_unknown/, "an unknown one is shown as it is, not dropped");

// an abandoned cart: the link and the coupon only when there are some
const cart = render("cart.abandoned", {
  storeName: "س",
  itemCount: 2,
  totalIqd: 9000,
  cartUrl: "/s/cart",
  couponCode: "BACK10",
});
assert.match(cart.body, /https:\/\/codiq\.test\/s\/cart/);
assert.match(cart.body, /BACK10/);
const bare = render("cart.abandoned", { storeName: "س", itemCount: 2, totalIqd: 9000 });
assert.doesNotMatch(bare.body, /الكوبون|http/);
NOT_STOCK(bare, "an abandoned cart");

// the trial ending: tomorrow, in two days, in N days; the date when known; the reply only
// when a reply address exists (a promise the deployment cannot keep is worse than none)
assert.match(render("trial.ending", { daysLeft: 1 }).subject, /غداً/);
assert.match(render("trial.ending", { daysLeft: 2 }).subject, /بعد يومين/);
const trial = render("trial.ending", { daysLeft: 3, endsAt: "2026-12-01T00:00:00.000Z" });
assert.match(trial.subject, /بعد 3 أيام/);
assert.match(trial.body, /\(2026-12-01\)/);
assert.doesNotMatch(trial.body, /راسلنا/, "no reply address → no invitation to reply");
assert.match(trial.body, /لا يُحذف شيء/, "it says nothing is deleted");
process.env.CODIQ_SUPPORT_EMAIL = "support@codiq.test";
assert.match(
  render("trial.ending", { daysLeft: 3 }).body,
  /راسلنا/,
  "a reply address → the invitation"
);
delete process.env.CODIQ_SUPPORT_EMAIL;

// the daily digest: «waiting» only when there is something to act on
const quiet = render(
  "merchant.daily_digest",
  { storeName: "س", date: "2026-11-29", ordersToday: 0, revenueTodayIqd: 0, ordersWaiting: 0 },
  "merchant"
);
assert.doesNotMatch(quiet.body, /ينتظر/);
const busy = render("merchant.daily_digest", { storeName: "س", ordersWaiting: 12 }, "merchant");
assert.match(busy.body, /12 طلباً ينتظر/);
NOT_STOCK(busy, "a digest");

// back in stock: a one-time answer, with its link
const back = render("stock.back_in_stock", {
  storeName: "س",
  productName: "قميص",
  priceIqd: 15000,
  productUrl: "/s/p/1",
});
assert.match(back.subject, /قميص عاد للتوفر/);
assert.match(back.body, /https:\/\/codiq\.test\/s\/p\/1/);
assert.match(back.body, /لمرة واحدة/);

// a maintenance window: scheduled (with the owner's sentence when there is one), cancelled
// before it began (nothing stops) or while it ran (over early), and ended
const window = {
  subject: "الدفع الإلكترونيّ",
  startsAtLocal: "2026-12-01 02:00",
  endsAtLocal: "04:00",
};
const scheduled = render(
  "maintenance.scheduled",
  { ...window, messageAr: "نحدّث المزوّد." },
  "merchant"
);
assert.match(scheduled.subject, /صيانة مجدولة — الدفع الإلكترونيّ/);
assert.match(scheduled.body, /بتوقيت بغداد/);
assert.match(scheduled.body, /نحدّث المزوّد/);
assert.doesNotMatch(render("maintenance.scheduled", window, "merchant").body, /\n\nنحدّث/);
assert.match(render("maintenance.cancelled", window, "merchant").subject, /أُلغيت الصيانة/);
assert.match(
  render("maintenance.cancelled", { ...window, phaseAtCancel: "active" }, "merchant").subject,
  /انتهت الصيانة مبكراً/
);
assert.match(render("maintenance.ended", window, "merchant").subject, /^انتهت الصيانة — /);
// ق-275: the subscription mail never falls through to the low-stock fallback.
assert.match(render("subscription.past_due", {}, "account").subject, /حلّ موعد دفع اشتراكك/);
assert.match(render("subscription.suspended", {}, "account").body, /لوحة التحكم تعمل/);
// ق-415: what the month costs, and the terms the next period begins with.
const dueNow = render("subscription.past_due", { monthlyPriceIqd: 60000 }, "account").body;
assert.match(dueNow, /سعر الشهر: 60,000 د\.ع/);
const terms = { planName: "النمو", from: "2026-12-20T22:30:00.000Z", priceBefore: 40000 };
const renewal = render(
  "subscription.renewal_terms",
  {
    ...terms,
    priceAfter: 60000,
    changes: [
      { label: "عدد المنتجات", unit: "count", from: 500, to: 1200 },
      { label: "عمولة طلبات السوق", unit: "bps", from: 350, to: 200 },
      { label: "الحزم", unit: "switch", from: 0, to: 1 },
    ],
  },
  "account"
);
assert.match(renewal.subject, /2026-12-21/, "the day in Baghdad");
assert.match(renewal.body, /يصبح سعر الشهر 60,000 د\.ع، وكان 40,000 د\.ع/);
assert.match(renewal.body, /عدد المنتجات: 1,200، وكان 500/);
assert.match(renewal.body, /عمولة طلبات السوق: 2%، وكان 3\.5%/);
assert.match(renewal.body, /الحزم: متاح، وكان غير متاح/);
// ق-419: a store's own domain — the record to put back and until when, and why it was let go.
const failing = render(
  "store.domain_failing",
  {
    storeName: "متجر سارة",
    hostname: "shop.sara.example",
    settingsPath: "/merchant/dashboard/settings/domain",
    record: { type: "TXT", name: "_codiq-challenge.shop.sara.example", value: "codiq-verify=x" },
    until: "2026-12-20T22:30:00.000Z",
  },
  "merchant"
);
NOT_STOCK(failing, "a domain's missing record");
for (const said of [/TXT/, /_codiq-challenge\.shop\.sara\.example/, /codiq-verify=x/, /2026-12-21/])
  assert.match(failing.body, said);
assert.match(failing.body, /https:\/\/codiq\.test\/merchant\/dashboard\/settings\/domain/);
const letGo = (why) =>
  render(
    "store.domain_released",
    { storeName: "متجر سارة", hostname: "shop.sara.example", storePath: "/store/sara", why },
    "merchant"
  );
assert.match(letGo("records").body, /ناقصاً أسبوعاً/);
assert.match(letGo("moved").body, /متجر آخر/);
assert.match(letGo("moved").body, /https:\/\/codiq\.test\/store\/sara/);

// ق-568: a webhook address that was stopped — which one, his step, and whether it ever answered.
const stopped = (lastStatus) =>
  render(
    "store.webhook_stopped",
    { storeName: "متجر سارة", storeSlug: "sara", host: "erp.sara.example", lastStatus },
    "merchant"
  );
NOT_STOCK(stopped(500), "a stopped webhook address");
for (const said of [/متجر سارة/, /erp\.sara\.example/, /كان 500/, /«شغّله من جديد»/])
  assert.match(stopped(500).body, said);
assert.match(
  stopped(500).body,
  /codiq\.test\/merchant\/stores\/sara\/dashboard\/settings\/webhooks/
);
assert.match(stopped(null).body, /لم يصلنا منه جواب/);

// ق-538: the answer to an agency's paper — until when the badge shows, or why it does not.
const agency = (decision, more) =>
  render(
    "brand.agency_answered",
    {
      ...{ storeName: "متجر سارة", brandName: "نور", decision, ...more },
      settingsPath: "/merchant/stores/sara/dashboard/products/brands",
    },
    "merchant"
  );
const accepted = agency("approve", { endsOn: "2027-12-26" });
NOT_STOCK(accepted, "an agency's answer");
assert.match(accepted.subject, /ظهرت شارة «وكيل معتمد»/);
assert.match(accepted.body, /حتى 2027-12-26/);
for (const decision of ["reject", "withdraw"]) {
  const told = agency(decision, { note: "الختم غير ظاهر" });
  assert.doesNotMatch(told.subject, /ظهرت شارة/, decision);
  assert.match(told.body, /السبب: الختم غير ظاهر/, decision);
  assert.match(told.body, /codiq\.test\/merchant\/stores\/sara\/dashboard\/products\/brands/);
}

const samePrice = render("subscription.renewal_terms", { ...terms, priceAfter: 40000 }, "account");
assert.match(samePrice.body, /يبقى سعر الشهر 40,000 د\.ع/);
assert.match(
  render("maintenance.ended", {}, "merchant").subject,
  /المنصّة/,
  "no subject → «المنصّة»"
);

// the fallback IS the low-stock alert, with the forecast only when there is one
const low = render(
  "stock.low",
  { storeName: "س", productName: "قميص", sku: "Q1", stockQuantity: 2 },
  "merchant"
);
assert.match(low.subject, /مخزون منخفض — قميص/);
assert.doesNotMatch(low.body, /يكفي/);
const forecast = render(
  "stock.low",
  { productName: "قميص", stockQuantity: 2, daysRemaining: 3, forecastWindowDays: 14 },
  "merchant"
);
assert.match(forecast.body, /آخر 14 يوماً، يكفي هذا المخزون ~3/);

// who gets a reply path, and which mail provider the environment configures
const mail = await import("../src/notifications/notification-provider.ts");
const SUPPORT = { CODIQ_SUPPORT_EMAIL: " help@codiq.test " };
assert.equal(mail.supportReplyTo("merchant", SUPPORT), "help@codiq.test");
assert.equal(mail.supportReplyTo("account", SUPPORT), "help@codiq.test");
assert.equal(mail.supportReplyTo("customer", SUPPORT), undefined, "a shopper replies to his shop");
assert.equal(mail.supportReplyTo("merchant", {}), undefined);
assert.equal(mail.smtpSettingsFromEnv({ CODIQ_SMTP_HOST: "smtp.x" }), null, "no sender → none");
const smtp = mail.smtpSettingsFromEnv({
  CODIQ_SMTP_HOST: "smtp.x",
  CODIQ_SMTP_FROM: "no-reply@x",
  CODIQ_SMTP_SECURE: "true",
});
assert.deepEqual([smtp.port, smtp.secure, smtp.user], [587, true, undefined]);
assert.deepEqual(
  mail.httpMailSettingsFromEnv({ CODIQ_RESEND_API_KEY: "k", CODIQ_SMTP_FROM: "f@x" }),
  {
    apiKey: "k",
    from: "f@x",
  }
);
assert.equal(mail.httpMailSettingsFromEnv({ CODIQ_RESEND_API_KEY: "k" }), null);
assert.equal(mail.isEmailProviderConfigured({}), false);
assert.equal(
  mail.isEmailProviderConfigured({ CODIQ_RESEND_API_KEY: "k", CODIQ_MAIL_FROM: "f@x" }),
  true
);

console.log(JSON.stringify({ suite: "notification-render", status: "passed" }));
