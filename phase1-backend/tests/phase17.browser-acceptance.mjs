/**
 * codiq phase 17 browser acceptance — the public landing signs a merchant up for
 * real, the owner drives approval policy and settlements from the dashboard, the
 * merchant sees their dues, and a store host lands in its storefront.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import { startWebServer } from "./helpers/web-server.mjs";
import { planChange } from "./helpers/plan-change.js";

const runId = `phase17-ui-${Date.now().toString(36)}`;
const port = 3172;
const base = `http://127.0.0.1:${port}`;
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
process.env.SESSION_JWT_SECRET = "phase17-browser-seed-secret-not-for-production";

const { prisma } = await import("../src/db/prisma.ts");
const { createTypedSession } = await import("../src/auth/identity.ts");
const { web } = startWebServer({
  port,
  dbUrl,
  env: {
    SESSION_JWT_SECRET: "phase17-browser-seed-secret-not-for-production",
  },
});

const artifactsDir = process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu/webdev-static-assets";
fs.mkdirSync(artifactsDir, { recursive: true });
const executablePath =
  process.env.CODIQ_CHROMIUM_PATH ??
  (process.platform === "linux" ? "/usr/bin/chromium" : undefined);

async function waitFor(url) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function json(path, init = {}) {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  });
  return { response, body: await response.json().catch(() => null) };
}

const browser = await chromium.launch({ executablePath, headless: true });
try {
  await waitFor(`${base}/api/health`);
  await prisma.$executeRawUnsafe(
    "TRUNCATE TABLE settlements, ledger_entries, notification_outbox, staff_sessions, staff_membership_permission_overrides, store_staff_memberships, staff, inventory_reservations, checkout_requests, cart_items, shopping_carts, customer_addresses, order_status_events, order_items, store_orders, inventory_movements, product_images, products, product_categories, customer_sessions, customers, merchant_sessions, stores, merchants, platform_owner_sessions, platform_owners, storefront_rate_limits CASCADE"
  );
  await prisma.platformSetting.upsert({
    where: { key: "merchant_self_registration_mode" },
    create: { key: "merchant_self_registration_mode", value: "auto" },
    update: { value: "auto" },
  });
  // ق-253: the platform ships with no contact details; the footer shows what the owner set.
  for (const [key, value] of [
    ["platform.contact.email", "contact@example.test"],
    ["platform.contact.phone", "+9647701234567"],
  ])
    await prisma.platformSetting.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });

  const ownerEmail = `${runId}.owner@codiq.test`;
  const ownerPassword = "Phase17OwnerPass123!";
  const merchantEmail = `${runId}.merchant@codiq.test`;
  const merchantPassword = "Phase17MerchantPass123!";
  const storeSlug = `p17-${runId.slice(-8)}`;

  const ownerRegister = await json("/api/auth/platform/register", {
    method: "POST",
    body: JSON.stringify({
      email: ownerEmail,
      password: ownerPassword,
      displayName: "مالك قبول 17",
    }),
  });
  assert.equal(ownerRegister.response.status, 201);

  // ---------- the public landing signs a merchant up for real ----------
  const landing = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const landingPage = await landing.newPage();
  await landingPage.goto(`${base}/`);
  await landingPage.getByTestId("landing-plan-free").waitFor();
  await landingPage.getByTestId("landing-plan-growth").waitFor();
  await landingPage.getByTestId("landing-plan-pro").waitFor();

  // PC-1: the footer's contact details are the OWNER'S settings, not compiled-in
  // strings. Asserted in a real browser because the promise is a rendering one:
  // the page paints the compiled-in fallback with no request in its path (ق-137)
  // and then reconciles, so what has to be true is that a visitor ends up looking
  // at the PUBLISHED values — and that the wa.me link is built from the number,
  // not from a second copy of it.
  const { body: publishedContact } = await json("/api/public/contact");
  assert.deepEqual(
    Object.keys(publishedContact.contact).sort(),
    ["email", "phone", "whatsapp"],
    "PC-1: the public contact read publishes three fields and nothing else"
  );
  await landingPage.getByTestId("footer-contact-email").waitFor();
  assert.equal(
    await landingPage.getByTestId("footer-contact-email").getAttribute("href"),
    `mailto:${publishedContact.contact.email}`,
    "PC-1: the footer's email link is the published setting"
  );
  assert.equal(
    await landingPage.getByTestId("footer-contact-phone").getAttribute("href"),
    `tel:${publishedContact.contact.phone}`,
    "PC-1: …and the phone link dials the published number, whatever the visitor is shown"
  );
  assert.equal(
    await landingPage.getByTestId("footer-contact-whatsapp").getAttribute("href"),
    `https://wa.me/${publishedContact.contact.whatsapp.replace(/\D/g, "")}`,
    "PC-1: …and WhatsApp is built from that number rather than kept as a second copy"
  );

  await landingPage.getByTestId("closing-signup").click();
  await landingPage.getByTestId("signup-store-name").fill("متجر قبول 17");
  await landingPage.getByTestId("signup-store-slug").fill(storeSlug);
  await landingPage.getByTestId("signup-owner-name").fill("صاحب متجر القبول");
  await landingPage.getByTestId("signup-phone").fill("07709000017");
  await landingPage.getByTestId("signup-email").fill(merchantEmail);
  await landingPage.getByTestId("signup-password").fill(merchantPassword);
  const signupResponsePromise = landingPage.waitForResponse(
    (response) =>
      response.url().endsWith("/api/public/merchants/register") &&
      response.request().method() === "POST"
  );
  await landingPage.getByTestId("signup-submit").click();
  assert.equal(
    (await signupResponsePromise).status(),
    201,
    "landing signup must create the merchant"
  );
  await landingPage.getByTestId("signup-success").waitFor();
  // ع-14, ق-501: the three questions come once he is inside, and lead to his dashboard.
  await landingPage.getByTestId("survey-business-type").selectOption("عطور");
  await landingPage.getByTestId("survey-channel-instagram").check({ force: true });
  await landingPage.getByTestId("survey-orders-1-50").check({ force: true });
  await landingPage.getByTestId("signup-enter").click();
  await landingPage.waitForURL(`**/merchant/stores/${storeSlug}/dashboard`);
  const surveyed = await prisma.store.findUnique({
    where: { slug: storeSlug },
    select: { businessType: true, merchant: { select: { signupChannels: true } } },
  });
  assert.equal(surveyed.businessType, "عطور", "ع-14: the business type prefills the profile");
  assert.deepEqual(surveyed.merchant.signupChannels, ["instagram"]);
  await landingPage.screenshot({
    path: `${artifactsDir}/phase17-landing-signup.png`,
    fullPage: true,
  });
  await landing.close();

  // ---------- owner: approval policy + a pending request lifecycle ----------
  const ownerContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const ownerPage = await ownerContext.newPage();
  await ownerPage.goto(`${base}/platform/login`);
  await ownerPage.locator('input[name="email"]').fill(ownerEmail);
  await ownerPage.locator('input[name="password"]').fill(ownerPassword);
  await ownerPage.getByRole("button", { name: "تسجيل الدخول" }).click();
  await ownerPage.waitForURL("**/platform/dashboard");
  await ownerPage.goto(`${base}/platform/dashboard/merchants/registration-requests`);
  const manualModePromise = ownerPage.waitForResponse(
    (response) =>
      response.url().endsWith("/api/platform/settings/registration") &&
      response.request().method() === "PUT"
  );
  await ownerPage.getByTestId("registration-mode-manual").click();
  await ownerPage.getByTestId("confirm-accept").click();
  assert.equal((await manualModePromise).status(), 200);
  const modeIs = (mode) =>
    ownerPage.locator(`[data-testid="registration-mode-${mode}"][aria-pressed="true"]`).waitFor();
  await modeIs("manual");

  const pendingEmail = `${runId}.pending@codiq.test`;
  const pendingRegister = await json("/api/public/merchants/register", {
    method: "POST",
    body: JSON.stringify({
      ownerName: "صاحب المتجر",
      phone: "+9647100309701",
      businessName: "تاجر معلق 17",
      storeName: "متجر معلق",
      storeSlug: `p17p-${runId.slice(-8)}`,
      email: pendingEmail,
      password: "Pending17Password!",
      businessType: "عطور",
      salesChannels: ["whatsapp"],
      monthlyOrders: "51-300",
    }),
  });
  assert.equal(pendingRegister.response.status, 201);
  assert.equal(pendingRegister.body.approvalStatus, "pending");
  await ownerPage.getByRole("button", { name: "تحديث" }).click();
  await ownerPage.getByTestId(`registration-request-${pendingEmail}`).waitFor();
  // ع-14: the owner reads the applicant's survey answers beside the application.
  assert.equal(
    await ownerPage.getByTestId(`registration-survey-${pendingEmail}`).textContent(),
    "عطور · واتساب · الطلبات شهرياً: ٥١–٣٠٠"
  );
  const approvePromise = ownerPage.waitForResponse(
    (response) => response.url().includes("/approval") && response.request().method() === "POST"
  );
  await ownerPage.getByTestId("registration-approve").click();
  assert.equal((await approvePromise).status(), 200, "approval must succeed from the UI");
  await ownerPage.screenshot({
    path: `${artifactsDir}/phase17-owner-registrations.png`,
    fullPage: true,
  });
  // Restore auto mode for suite isolation.
  await ownerPage.getByTestId("registration-mode-auto").click();
  await ownerPage.getByTestId("confirm-accept").click();
  await modeIs("auto");

  // ---------- finance: a completed order books commission; the owner settles ----------
  const store = await prisma.store.findUnique({
    where: { slug: storeSlug },
    select: { id: true, merchantId: true },
  });
  const tokenMerchant = await createTypedSession("merchant", store.merchantId, store.id);
  const order = await prisma.storeOrder.create({
    data: {
      storeId: store.id,
      orderNumber: "P17-UI-0001",
      status: "new",
      customerName: "زبون قبول 17",
      // ق-300: an order the market brought carries the market's commission.
      viaMarket: true,
      subtotalIqd: 20000,
      deliveryFeeIqd: 4000,
      totalIqd: 24000,
    },
  });
  for (const [toStatus, expectedVersion] of [
    ["processing", 1],
    ["preparation", 2],
    ["out_for_delivery", 3],
    ["completed", 4],
  ]) {
    const transition = await json(`/api/merchant/stores/${storeSlug}/orders/${order.id}/status`, {
      method: "POST",
      headers: { authorization: `Bearer ${tokenMerchant}` },
      body: JSON.stringify({
        toStatus,
        expectedVersion,
        ...(toStatus === "out_for_delivery" ? { courierName: "ناقل قبول 17" } : {}),
      }),
    });
    assert.equal(transition.response.status, 200, `${toStatus} must succeed`);
  }

  await ownerPage.goto(`${base}/platform/dashboard/commissions`);
  await ownerPage.getByTestId(`finance-merchant-${merchantEmail}`).waitFor();
  await ownerPage.getByTestId(`finance-settle-${merchantEmail}`).click();
  const settlePromise = ownerPage.waitForResponse(
    (response) =>
      response.url().endsWith("/api/platform/finance/settlements") &&
      response.request().method() === "POST"
  );
  await ownerPage.getByTestId("finance-settle-confirm").click();
  assert.equal((await settlePromise).status(), 201, "settlement must be recorded from the UI");
  await ownerPage.getByTestId("finance-notice").waitFor();

  // ---------- ق-409: the period closed on the merchant's account; his payment evens it ----------
  const { commissionIqd } = await prisma.settlement.findFirstOrThrow({
    where: { merchantId: store.merchantId },
  });
  assert.ok(commissionIqd > 0, "the order booked a commission");
  const merchantCard = ownerPage.getByTestId(`finance-merchant-${merchantEmail}`);
  const owed = await merchantCard.getByTestId("finance-balance").innerText();
  assert.match(owed, /^على التاجر/, owed);
  await merchantCard.getByRole("spinbutton", { name: "المبلغ" }).fill(String(commissionIqd));
  await merchantCard.getByTestId("account-payment-save").dblclick();
  await merchantCard.getByTestId("account-payment").waitFor();
  await merchantCard.getByTestId("finance-balance").waitFor({ state: "detached" });
  assert.equal(
    await prisma.merchantPayment.count({ where: { merchantId: store.merchantId } }),
    1,
    "two presses are one payment"
  );
  await ownerPage.screenshot({ path: `${artifactsDir}/phase17-owner-finance.png`, fullPage: true });

  // ---------- ق-410: a plan is changed after its outcome is read and confirmed ----------
  await ownerPage.goto(`${base}/platform/dashboard/subscriptions`);
  const planRow = ownerPage.getByTestId(`subscription-row-${merchantEmail}`);
  await planRow.waitFor();
  const planSelect = planRow.getByTestId("subscription-plan-select");
  const planBefore = await planSelect.inputValue();
  const paidPlans = await prisma.plan.findMany({
    where: { isActive: true, monthlyPriceIqd: { gt: 0 }, code: { not: planBefore } },
    orderBy: { monthlyPriceIqd: "asc" },
  });
  const planAfter = paidPlans[0];
  const isPlanWrite = (response) =>
    response.url().endsWith(`/merchants/${store.merchantId}/subscription`) &&
    response.request().method() === "PUT";
  let planWrites = 0;
  ownerPage.on("response", (response) => (planWrites += isPlanWrite(response) ? 1 : 0));
  const move = planRow.getByTestId("subscription-plan-move");
  await planSelect.selectOption(planAfter.code);
  await move.click();
  const question = ownerPage.getByTestId("confirm-dialog");
  await question.getByText(planAfter.name).first().waitFor();
  await ownerPage.screenshot({ path: `${artifactsDir}/phase17-plan-change.png` });
  await question.getByTestId("confirm-cancel").click();
  await question.waitFor({ state: "detached" });
  assert.equal(planWrites, 0, "«إلغاء» changes nothing");
  await planRow.getByTestId("payment-received").check();
  await move.click();
  const planPromise = ownerPage.waitForResponse(isPlanWrite);
  await question.getByTestId("confirm-accept").click();
  assert.equal((await planPromise).status(), 200, "the plan must change from the UI");
  await ownerPage.getByTestId("subscription-notice").waitFor();
  await planRow.getByTestId("subscription-payments").click();
  await planRow.getByTestId("account-payment").nth(1).waitFor();
  await ownerPage.screenshot({
    path: `${artifactsDir}/phase17-owner-subscriptions.png`,
    fullPage: true,
  });
  await ownerContext.close();

  // ---------- merchant sees dues and the recorded settlement ----------
  const merchantContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const merchantPage = await merchantContext.newPage();
  await merchantPage.goto(`${base}/merchant/login`);
  await merchantPage.locator('input[name="identifier"]').fill(merchantEmail);
  await merchantPage.locator('input[name="password"]').fill(merchantPassword);
  await merchantPage.getByRole("button", { name: "تسجيل الدخول" }).click();
  await merchantPage.waitForURL(`**/merchant/stores/${storeSlug}/dashboard`);
  await merchantPage.goto(`${base}/merchant/stores/${storeSlug}/dashboard/orders/settlements`);
  await merchantPage.getByTestId("merchant-finance-entry").first().waitFor();
  await merchantPage.getByText("P17-UI-0001").first().waitFor();
  // platform review: the commission names its rate, not the plan's code («growth»)
  const entryLine = await merchantPage.getByTestId("merchant-finance-entry").first().innerText();
  assert.match(entryLine, /٪/, entryLine);
  assert.doesNotMatch(entryLine, /\([a-z_-]+\)/, entryLine);
  // ق-408: what he owes is the plan and the commission; the cash at the door is his.
  const wallet = merchantPage.getByTestId("merchant-wallet");
  assert.match(await wallet.getByTestId("wallet-you-owe").innerText(), /عليك لكودك/);
  await merchantPage.getByTestId("settlement-row").waitFor();
  await merchantPage.getByTestId("account-payment").nth(1).waitFor();
  await merchantPage.screenshot({
    path: `${artifactsDir}/phase17-merchant-finance.png`,
    fullPage: true,
  });
  await wallet.getByRole("link").click();
  const holdings = merchantPage.getByTestId("courier-holdings");
  await holdings.getByText("ناقل قبول 17").waitFor();
  assert.match(
    await holdings.innerText(),
    /٢٤٬٠٠٠/,
    "the company holds the whole cash at the door"
  );
  await merchantPage.getByRole("heading", { name: "نقد التوصيل", level: 1 }).waitFor();
  await merchantPage.locator("aside").getByText("نقد التوصيل").first().waitFor();

  // ---------- ق-413: all the cash out there, and where a returned order's went ----------
  const DAY = 86_400_000;
  const delivered = (n, days, extra) =>
    prisma.storeOrder.create({
      data: {
        storeId: store.id,
        orderNumber: `P17-UI-100${n}`,
        customerName: "زبون قبول 17",
        status: "completed",
        subtotalIqd: 10_000,
        totalIqd: 10_000,
        createdAt: new Date(Date.now() - days * DAY),
        statusUpdatedAt: new Date(Date.now() - days * DAY),
        ...extra,
      },
    });
  await delivered(1, 70, {});
  const sentBack = await json(`/api/merchant/stores/${storeSlug}/orders/${order.id}/status`, {
    method: "POST",
    headers: { authorization: `Bearer ${tokenMerchant}` },
    body: JSON.stringify({ toStatus: "returned", expectedVersion: 5, returnReason: "other" }),
  });
  assert.equal(sentBack.response.status, 200, JSON.stringify(sentBack.body));
  await merchantPage.reload();
  await holdings.getByText("بلا اسم شركة").waitFor();
  const heldTotal = holdings.getByTestId("held-total");
  assert.match(await heldTotal.innerText(), /٣٤٬٠٠٠/, "the old order and the returned one, both");
  const cash = merchantPage.getByTestId("outstanding-cash");
  await cash.getByRole("checkbox", { name: /P17-UI-0001/ }).check();
  await cash.getByTestId("mark-refunded").click();
  await merchantPage.screenshot({ path: `${artifactsDir}/phase17-cash-refunded.png` });
  await merchantPage.getByTestId("confirm-dialog").getByTestId("confirm-accept").click();
  await heldTotal.filter({ hasText: "١٠٬٠٠٠" }).waitFor();
  await merchantPage.screenshot({
    path: `${artifactsDir}/phase17-delivery-cash.png`,
    fullPage: true,
  });

  // ---------- ق-415: the price and the limits of his next period, before he pays ----------
  const { id: ownerId } = await prisma.platformOwner.findFirstOrThrow({
    where: { email: ownerEmail },
  });
  const ownerToken = await createTypedSession("platform_owner", ownerId);
  const asOwner = async (path, method, body) => {
    const answer = await json(`/api/platform${path}`, {
      method,
      headers: { authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify(body),
    });
    assert.ok(answer.response.ok, JSON.stringify(answer.body));
    return answer.body;
  };
  const { plan: own } = await asOwner("/plans", "POST", {
    code: storeSlug,
    name: "خطة قبول 17",
    monthlyPriceIqd: 40_000,
    limits: { max_stores: 1, max_products: 500, max_monthly_orders: 100 },
  });
  const change = await planChange(prisma, store.merchantId, {
    planCode: own.code,
    paymentReceived: true,
  });
  await asOwner(`/merchants/${store.merchantId}/subscription`, "PUT", change);
  await asOwner(`/plans/${own.id}`, "PATCH", {
    monthlyPriceIqd: 60_000,
    limits: { max_products: 900 },
    isActive: false,
  });
  await merchantPage.goto(`${base}/merchant/stores/${storeSlug}/dashboard/settings/subscription`);
  assert.match(await merchantPage.getByTestId("subscription-plan").innerText(), /٤٠٬٠٠٠/);
  const coming = await merchantPage.getByTestId("subscription-coming-terms").innerText();
  assert.match(coming, /٦٠٬٠٠٠/, coming);
  assert.match(coming, /عدد المنتجات: ٩٠٠، وهو الآن ٥٠٠/, coming);
  await merchantPage.getByTestId("subscription-renewal").scrollIntoViewIfNeeded();
  await merchantPage.screenshot({ path: `${artifactsDir}/phase17-renewal-terms.png` });

  // ---------- a store host lands in its storefront ----------
  const subdomain = (
    await prisma.store.findUnique({ where: { id: store.id }, select: { defaultSubdomain: true } })
  ).defaultSubdomain;
  await merchantPage.goto(`${base}/?codiq_host=${subdomain}.${new URL(base).hostname}`);
  await merchantPage.waitForURL(`**/store/${storeSlug}`);
  await merchantPage.screenshot({
    path: `${artifactsDir}/phase17-host-storefront.png`,
    fullPage: true,
  });
  await merchantContext.close();

  console.log(
    JSON.stringify(
      {
        phase: 17,
        flow: {
          landingPlansVisible: 3,
          landingContactLinksMatchPublishedSettings: true,
          landingSignup: 201,
          manualModePersisted: 200,
          pendingApprovedFromUI: 200,
          settlementFromUI: 201,
          paymentFromUI: 1,
          planChangeConfirmed: 200,
          merchantSeesLedgerEntry: true,
          courierHoldsTheCash: true,
          returnedCashMarkedFromUI: true,
          renewalTermsShown: true,
          hostRedirectedToStorefront: `/store/${storeSlug}`,
        },
        screenshots: [
          "phase17-landing-signup.png",
          "phase17-owner-registrations.png",
          "phase17-owner-finance.png",
          "phase17-plan-change.png",
          "phase17-owner-subscriptions.png",
          "phase17-merchant-finance.png",
          "phase17-cash-refunded.png",
          "phase17-delivery-cash.png",
          "phase17-renewal-terms.png",
          "phase17-host-storefront.png",
        ].map((name) => `${artifactsDir}/${name}`),
      },
      null,
      2
    )
  );
} finally {
  await browser.close();
  web.kill("SIGTERM");
  await prisma.$disconnect();
}
