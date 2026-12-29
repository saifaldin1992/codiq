/**
 * ق-561 — the first merchants' offer in a real browser.
 *
 *   1. a merchant in his free month reads it on «باقتي واشتراكي»: the price, the last day to pay
 *      and the seats left; ten days after the month there is nothing to read;
 *   2. the owner reads the seats over «اشتراكات التجار»; he writes down a payment that came on the
 *      seventh day, and the question before it says the offer's price;
 *   3. the merchant then reads his price and the day it ends.
 *
 * Run: pnpm first-offer:browser
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import {
  merchantWithStore,
  phoneBrowser,
  registerOwner,
  signInMerchantOnPage,
  signInPage,
} from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `offer${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({
  port: 3341,
  dbUrl,
  env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const { expireLapsedTrials } = await import("../src/notifications/trial-expiry-scanner.ts");
const { baghdadDay } = await import("../src/services/store-traffic.service.ts");
const digits = new Intl.NumberFormat("ar-IQ-u-nu-latn");
const [OFFER, FULL] = [22_500, 45_000].map((price) => `${digits.format(price)} د.ع`);
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000);
const says = async (place, ...words) => {
  await place.waitFor();
  const text = (await place.innerText()).replace(/\s+/g, " ");
  for (const one of words) assert.ok(text.includes(one), `«${one}» in: ${text}`);
};
const onePhoneWide = async (page) =>
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

const pictures = process.env.SHOTS;
const picture = async (page, name) =>
  pictures && page.screenshot({ path: `${pictures}/offer-${name}.png`, fullPage: true });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const session = await phoneBrowser();
  browser = session.browser;
  const { email, password, store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  await registerOwner(base, `${runId}.owner@codiq.test`, "FirstOffer!2026Strong");

  // ── 1. told ────────────────────────────────────────────────────────────────
  const page = await session.phone("merchant");
  await signInMerchantOnPage(page, base, email, password);
  const plans = `${base}/merchant/stores/${store.slug}/dashboard/settings/subscription`;
  await page.goto(plans);
  const open = page.getByTestId("first-offer-open");
  await says(open, `باقة 45 بـ${OFFER} في الشهر لأول شهرين، ثم ${FULL}`, "بقي", "آخر يوم للدفع");
  assert.match(await open.innerText(), /بقي \d+ مقعد\p{L}*\.|بقي \d+ مقاعد\./u);
  await onePhoneWide(page);
  await picture(page, "open-phone");
  await prisma.merchantSubscription.updateMany({
    where: { merchantId: store.merchantId },
    data: { startedAt: daysAgo(40), endsAt: daysAgo(3) },
  });
  await expireLapsedTrials();
  await page.reload();
  await page.getByTestId("subscription-plan").getByText("المجانية").waitFor();
  assert.equal(await open.count(), 0, "ten days after the month it is not his to take");

  // ── 2. a payment of the seventh day, written on the tenth ──────────────────
  const owner = await signInPage(browser, base, {
    path: "/platform/login",
    email: `${runId}.owner@codiq.test`,
    password: "FirstOffer!2026Strong",
    landing: "**/platform/dashboard",
    viewport: { width: 390, height: 844 },
  });
  await owner.goto(`${base}/platform/dashboard/subscriptions`);
  const seats = owner.getByTestId("first-offer-seats");
  await says(seats, `عرض أول ${digits.format(100)} تاجر`, OFFER, FULL);
  const row = owner.getByTestId(`subscription-row-${email}`);
  await row.getByTestId("subscription-plan-select").selectOption("growth");
  await row.getByTestId("payment-received").check();
  await row.getByLabel("تاريخ الدفع").fill(baghdadDay(daysAgo(3)));
  await picture(owner, "owner-phone");
  await row.getByTestId("subscription-plan-move").click();
  const question = owner.getByRole("alertdialog").or(owner.getByRole("dialog"));
  await says(question, `بسعر عرض أول ${digits.format(100)} تاجر: ${OFFER}`);
  await owner.getByTestId("confirm-accept").click();
  await says(row.getByTestId("subscription-offer-badge"), `سعره ${OFFER} حتى`);
  await says(row.getByTestId("renewal-price"), OFFER);
  await onePhoneWide(owner);
  await picture(owner, "owner-after-phone");

  // ── 3. his price, and the day it ends ──────────────────────────────────────
  await page.reload();
  await says(page.getByTestId("first-offer-held"), `سعرك ${OFFER} في الشهر حتى`, `ثم ${FULL}`);
  await says(page.getByTestId("subscription-plan"), "باقة 45", OFFER);
  await onePhoneWide(page);
  await picture(page, "held-phone");

  assert.deepEqual(session.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "first-offer-browser", ok: true }));
} finally {
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
