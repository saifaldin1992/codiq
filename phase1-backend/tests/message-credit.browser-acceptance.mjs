/**
 * ق-516, ق-517 — the message credit on the two dashboards.
 *
 *   1. The merchant opens «رصيد الرسائل» from his menu: what is left, what each message takes, and
 *      each code by its order; the filter keeps one kind.
 *   2. Nearly spent, he is told over every screen; at zero he is told his orders go on.
 *   3. The owner finds him, sells him 500 codes once the money came, and reads the sale; without
 *      «استلمت المبلغ» the button does not work.
 *   4. The owner is warned when a code leaves him under three dinars; a new price is on the next sale.
 *   5. The merchant finds what was added.
 *
 * Run: pnpm message-credit:browser
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  merchantDesk,
  openFromMenu,
  registerOwner,
  signInPage,
} from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { PHONE_CODES } from "./helpers/fake-codes.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `credit${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({
  ...{ port: 3377, dbUrl, ...PHONE_CODES },
  env: { ...PHONE_CODES.env, CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const SHOTS = process.env.SHOTS;
const shot = (page, name) =>
  SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const text = (page, id) => page.getByTestId(id).innerText();
const has = async (page, id, words) =>
  page.getByTestId(id).filter({ hasText: words }).first().waitFor();

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const desk = await merchantDesk(prisma, registerMerchantDirect, base, runId);
  browser = desk.browser;
  const { page: his, store, errors } = desk;
  const { merchantId } = await prisma.store.findUnique({ where: { id: store.id } });
  const businessName = `متجر الرصيد ${runId}`;
  await prisma.merchant.update({ where: { id: merchantId }, data: { businessName } });
  const take = (channel, units) =>
    prisma.messageCreditEntry.create({
      data: {
        ...{ merchantId, storeId: store.id, kind: "order_code", channel },
        ...{ codeId: randomUUID(), monthlyDelta: -units },
      },
    });
  await take("whatsapp", 1);
  await take("sms", 6);

  // ── 1. the merchant's page ───────────────────────────────────────────────
  await openFromMenu(his, "الرسائل", "رصيد الرسائل", "/orders/message-credit", "message-credit");
  await has(his, "credit-total", "93 رمزاً");
  assert.match(await text(his, "credit-monthly"), /100 رمز كل شهر/);
  assert.match(await text(his, "credit-costs"), /رمز برسالة عادية\s+6 رموز/);
  await his.getByTestId("credit-entry-order_code").first().waitFor();
  assert.equal(await his.getByTestId("credit-entry-order_code").count(), 2);
  await his.getByTestId("credit-filter-sms").click();
  await his.waitForFunction(
    () => document.querySelectorAll('[data-testid="credit-entry-order_code"]').length === 1
  );
  assert.match(await text(his, "credit-entry-order_code"), /رسالة عادية/);
  assert.equal(await his.getByTestId("message-credit-low").count(), 0, "he has enough");
  await shot(his, "merchant");

  // ── 2. nearly spent, then spent ──────────────────────────────────────────
  await take("whatsapp", 85);
  await his.reload();
  await has(his, "message-credit-low", "بقي لك 8 رموز.");
  await has(his, "credit-low", "حين تنفد تستمر طلباتك");
  await take("whatsapp", 8);
  await his.goto(`${base}/merchant/stores/${runId}/dashboard/orders`);
  await has(his, "message-credit-low", "نفد رصيدك من الرموز.");
  await shot(his, "merchant-spent");
  await his.getByTestId("message-credit-low").getByRole("link").click();
  await has(his, "credit-total", "0 رمز");

  // ── 3. the owner's sale ──────────────────────────────────────────────────
  const email = `${runId}.owner@codiq.test`;
  const password = "OwnerPass123!Strong";
  await registerOwner(base, email, password);
  const owner = await signInPage(browser, base, {
    ...{ path: "/platform/login", email, password },
    landing: (url) => url.pathname.startsWith("/platform/dashboard"),
  });
  owner.on("pageerror", (error) => errors.push(`owner: ${error}`));
  await owner.goto(`${base}/platform/dashboard/messages/credit`);
  await owner.getByTestId("credit-find").fill(runId);
  const row = `credit-merchant-${merchantId}`;
  await has(owner, row, "نفد رصيده");
  await owner.getByTestId("credit-who").selectOption(merchantId);
  assert.ok(await owner.getByTestId("credit-give").isDisabled(), "no money, no codes");
  await owner.getByTestId("credit-paid").check();
  await owner.getByTestId("credit-give").click();
  await has(owner, "credit-done", `أُضيف 500 رمز إلى ${businessName}`);
  await has(owner, row, "500 رمز");
  await has(owner, "credit-recent-row", businessName);
  assert.ok(!(await owner.getByTestId("credit-paid").isChecked()), "the next sale starts empty");

  // ── 4. the prices ────────────────────────────────────────────────────────
  const price = (field) => owner.getByTestId(`credit-price-${field}`);
  await price("whatsappCostIqd").fill("28");
  await price("smsCostIqd").fill("120");
  await has(owner, "credit-gain-small", "أقل من 3 دنانير");
  await price("packPriceIqd").fill("20000");
  assert.equal(await price("startGiftCodes").inputValue(), "50", "ق-540: his number too");
  await price("startGiftCodes").fill("0");
  await owner.getByTestId("credit-gain-small").waitFor({ state: "detached" });
  await owner.getByTestId("credit-prices-save").click();
  await has(owner, "credit-prices-saved", "حُفظت الأسعار.");
  await has(owner, "credit-pack-1000", "40,000");
  await shot(owner, "owner");

  // ── 5. what was added, and the gift for a finished first path (ق-540) ─────
  await prisma.messageCreditEntry.create({
    data: { merchantId, storeId: store.id, kind: "start_gift", extraDelta: 50 },
  });
  await his.reload();
  await has(his, "credit-total", "550 رمزاً");
  await has(his, "credit-entry-start_gift", "هدية إكمال خطوات متجرك");
  await has(his, "credit-entry-topup", "15,000");
  assert.equal(await his.getByTestId("message-credit-low").count(), 0);
  await his.setViewportSize({ width: 390, height: 844 });
  await owner.setViewportSize({ width: 390, height: 844 });
  for (const page of [his, owner]) {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(wide <= 390, `a phone shows it whole (${wide})`);
  }
  await shot(his, "merchant-phone");
  await shot(owner, "owner-phone");
  assert.deepEqual(errors, []);
  console.log("message-credit browser acceptance passed");
} finally {
  await prisma.platformSetting.deleteMany({ where: { key: "message_credit" } });
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
