import assert from "node:assert/strict";
import { ownProvisionedPassword } from "./helpers/own-provisioned-password.ts";
import fs from "node:fs";
import { chromium } from "playwright";
import { startWebServer } from "./helpers/web-server.mjs";

const runId = `phase8b-ui-${Date.now()}`;
const port = 3122;
const base = `http://127.0.0.1:${port}`;
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
process.env.SESSION_JWT_SECRET = "phase8b-browser-seed-secret-not-for-production";

const { prisma } = await import("../src/db/prisma.ts");
const { createTypedSession } = await import("../src/auth/identity.ts");
const { web } = startWebServer({
  port,
  dbUrl,
  env: {
    SESSION_JWT_SECRET: "phase8b-browser-seed-secret-not-for-production",
  },
});

async function waitFor(url) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function json(path, init = {}) {
  const response = await fetch(`${base}${path}`, init);
  return { response, body: await response.json().catch(() => null) };
}

function sessionCookie(response) {
  const setCookie = response.headers.get("set-cookie");
  assert.ok(setCookie, "Expected authenticated response to set a session cookie.");
  return setCookie.split(";", 1)[0];
}

async function browserLogin(page, kind, { email, password, storeSlug }) {
  await page.goto(`${base}/${kind === "merchant" ? "merchant" : "platform"}/login`);
  // P27-21: the merchant door no longer asks for a store, and its identity field
  // accepts a phone too — so the two kinds no longer share a label. (The owner's
  // ORDER FILTER further down still says «رابط المتجر» and is a different
  // control entirely; it is deliberately untouched.)
  await page
    .getByLabel(kind === "merchant" ? "البريد الإلكتروني أو رقم الهاتف" : "البريد الإلكتروني")
    .fill(email);
  await page.getByLabel("كلمة المرور", { exact: true }).fill(password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(
    kind === "merchant"
      ? new RegExp(`/merchant/stores/${storeSlug}/dashboard`)
      : /\/platform\/dashboard/
  );
}

try {
  await waitFor(`${base}/health`);
  // `storefront_rate_limits` belongs on this list and was the one table missing
  // from it. The limiter is keyed on `platform:<ip>` — 30 dashboard logins per
  // ten minutes — and every suite on this runner is the same 127.0.0.1 writing
  // into the same shared database, so the counter is a number this suite
  // INHERITS rather than one it sets. Ten consecutive runs walked it past the
  // ceiling and the owner login answered 429 instead of 200: four passes, six
  // failures. Nothing about phase 8B was wrong — it was reading another suite's
  // meter. Every other truncating suite already clears it.
  await prisma.$executeRawUnsafe(
    "TRUNCATE TABLE storefront_rate_limits, order_status_events, order_items, store_orders, inventory_movements, product_images, products, product_categories, customer_sessions, customers, merchant_sessions, stores, merchants, platform_owner_sessions, platform_owners CASCADE"
  );

  const ownerEmail = `${runId}.owner@codiq.test`;
  const merchantAEmail = `${runId}.merchant-a@codiq.test`;
  const merchantBEmail = `${runId}.merchant-b@codiq.test`;
  const ownerPassword = "Phase8BOwnerPass123!";
  let merchantPassword = "Phase8BMerchantPass123!";

  const ownerRegister = await json("/api/auth/platform/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: ownerEmail,
      password: ownerPassword,
      displayName: "مالك قبول 8B",
    }),
  });
  assert.equal(ownerRegister.response.status, 201);
  const ownerLogin = await json("/api/auth/platform/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: ownerEmail, password: ownerPassword }),
  });
  assert.equal(ownerLogin.response.status, 200);
  const ownerCookie = sessionCookie(ownerLogin.response);

  // P27-12: the merchant phone is unique across the PLATFORM, so a helper called
  // more than once needs a number per call — a shared literal answers 409 and
  // reads like a logic bug rather than the fixture mistake it is.
  let provisionedMerchants = 0;
  async function provisionMerchant(email, businessName, storeName) {
    provisionedMerchants += 1;
    const phone = `+964710066350${provisionedMerchants}`;
    const created = await json("/api/platform/merchants/manual", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: ownerCookie },
      body: JSON.stringify({
        ownerName: "صاحب المتجر",
        phone,
        email,
        temporaryPassword: merchantPassword,
        businessName,
        firstStoreName: storeName,
      }),
    });
    assert.equal(created.response.status, 201);
    return created.body;
  }
  const merchantA = await provisionMerchant(merchantAEmail, "تاجر قبول A", "متجر قبول A");
  const merchantB = await provisionMerchant(merchantBEmail, "تاجر قبول B", "متجر قبول B");
  // ق-218/ق-226: a hand-provisioned merchant replaces the provisioner's password
  // before any merchant surface opens — otherwise the login below lands on
  // «الأمان» and this suite waits for a dashboard that will never come. Only
  // merchant A ever signs in; B exists to be a foreign store, and a row that is
  // never logged into needs no password of its own.
  merchantPassword = await ownProvisionedPassword(base, merchantAEmail, merchantPassword);
  const storeA = merchantA.store;
  const storeB = merchantB.store;
  const customerA = await prisma.customer.create({
    data: {
      storeId: storeA.id,
      email: `${runId}.customer-a@codiq.test`,
      passwordHash: "not-used",
      fullName: "عميل متجر A",
    },
  });
  const productA = await prisma.product.create({
    data: {
      storeId: storeA.id,
      sku: "SNAPSHOT-001",
      name: "منتج لقطة الطلب",
      priceIqd: 1000,
      stockQuantity: 8,
      lowStockThreshold: 2,
    },
  });

  const seeded = {};
  async function createA(suffix, status, withItem = false) {
    const order = await prisma.storeOrder.create({
      data: {
        storeId: storeA.id,
        customerId: customerA.id,
        orderNumber: `UI-A-${suffix}`,
        status,
        customerName: customerA.fullName,
        customerEmail: customerA.email,
        recipientPhone: "07700000001",
        shippingGovernorate: "بغداد",
        shippingAddressLine1: "حي الاختبار",
        subtotalIqd: withItem ? 1000 : 500,
        totalIqd: withItem ? 1000 : 500,
        items: withItem
          ? {
              create: {
                productId: productA.id,
                sku: productA.sku,
                productName: productA.name,
                quantity: 1,
                unitPriceIqd: 1000,
                lineTotalIqd: 1000,
              },
            }
          : undefined,
      },
    });
    seeded[suffix] = order;
    return order;
  }
  const newOrder = await createA("NEW", "new", true);
  const processingOrder = await createA("PROCESSING", "processing");
  const preparationOrder = await createA("PREPARATION", "preparation");
  const deliveryOrder = await createA("DELIVERY", "out_for_delivery");
  const completedOrder = await createA("COMPLETED", "completed");
  const cancelledOrder = await createA("CANCELLED", "cancelled");
  const rejectedOrder = await createA("REJECTED", "rejected");
  const returnedOrder = await createA("RETURNED", "returned");
  const concurrentOrder = await createA("CONCURRENT", "new");
  for (let index = 0; index < 27; index += 1)
    await createA(`PAGE-${String(index).padStart(2, "0")}`, "new");
  const orderB = await prisma.storeOrder.create({
    data: {
      storeId: storeB.id,
      orderNumber: "UI-B-FOREIGN",
      status: "new",
      customerName: "عميل متجر B",
      subtotalIqd: 700,
      totalIqd: 700,
    },
  });
  await prisma.product.update({
    where: { id: productA.id },
    data: { name: "اسم المنتج بعد التعديل", priceIqd: 9999 },
  });
  const stockBefore = await prisma.product.findUniqueOrThrow({
    where: { id: productA.id },
    select: { stockQuantity: true },
  });
  const movementsBefore = await prisma.inventoryMovement.count({
    where: { productId: productA.id },
  });

  const browser = await chromium.launch({ headless: true });
  const merchantContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const merchantPage = await merchantContext.newPage();
  await browserLogin(merchantPage, "merchant", {
    email: merchantAEmail,
    password: merchantPassword,
    storeSlug: storeA.slug,
  });

  // ع-8 — the first path says how ready the store is and ends with sharing its link.
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard`);
  await merchantPage.getByTestId("merchant-onboarding").waitFor();
  const readyBefore = await merchantPage.getByTestId("onboarding-ready").innerText();
  assert.match(readyBefore, /^متجرك جاهز بنسبة [٠-٩]+٪$/, readyBefore);
  await merchantPage.evaluate(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: async () => {} });
  });
  await merchantPage.getByTestId("onboarding-cta-store_shared").click();
  await merchantPage.getByTestId("onboarding-cta-store_shared").waitFor({ state: "detached" });
  const readyAfter = await merchantPage.getByTestId("onboarding-ready").innerText();
  assert.notEqual(readyAfter, readyBefore, "ع-8: the share moves the percentage");
  const sharedAt = await prisma.store.findUniqueOrThrow({
    where: { id: storeA.id },
    select: { onboardingSharedAt: true },
  });
  assert.ok(sharedAt.onboardingSharedAt, "ع-8: the server kept the share");

  // ع-11 — the sidebar's account card opens the profile drawer; the name is edited in place.
  const profileCard = merchantPage.locator('[data-testid="profile-card"]:visible');
  await profileCard.filter({ hasText: "تاجر قبول A" }).waitFor();
  await profileCard.click();
  const drawer = merchantPage.getByTestId("profile-drawer");
  await drawer.getByTestId("profile-edit-ownerName").click();
  await drawer.getByTestId("profile-input-ownerName").fill("علي التاجر");
  await drawer.getByTestId("profile-input-ownerName").press("Enter");
  await drawer.getByTestId("profile-field-ownerName").filter({ hasText: "علي التاجر" }).waitFor();
  await drawer.screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu"}/a11-profile-drawer.png`,
  });
  await drawer.getByTestId("profile-edit-businessName").click();
  await drawer.getByTestId("profile-input-businessName").fill("ع");
  await drawer.getByTestId("profile-save-businessName").click();
  await drawer.getByTestId("profile-error").waitFor(); // too short: refused, still editing
  await drawer.getByTestId("profile-input-businessName").press("Escape");
  await drawer
    .getByTestId("profile-field-businessName")
    .filter({ hasText: "تاجر قبول A" })
    .waitFor();
  const kept = await prisma.merchant.findUniqueOrThrow({
    where: { id: merchantA.merchant.id },
    select: { ownerName: true, businessName: true },
  });
  assert.deepEqual(kept, { ownerName: "علي التاجر", businessName: "تاجر قبول A" });
  await merchantPage.keyboard.press("Escape");
  await profileCard.filter({ hasText: "علي التاجر" }).waitFor();

  // M-01, M-03, M-05: store-scoped list, searching, and cursor pagination.
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/orders`);
  await merchantPage.getByText("UI-A-PAGE-26").waitFor();
  assert.equal(await merchantPage.getByText("UI-B-FOREIGN").count(), 0);
  await merchantPage.getByLabel("البحث برقم الطلب").fill("UI-A-NEW");
  await merchantPage.getByLabel("البحث برقم الطلب").press("Enter");
  await merchantPage.getByText("UI-A-NEW").waitFor();
  await merchantPage.getByText("UI-A-PAGE-26").waitFor({ state: "detached" });
  await merchantPage.getByTestId("applied-filters").click();
  await merchantPage.getByText("UI-A-PAGE-26").waitFor();
  await merchantPage.getByRole("button", { name: "تحميل المزيد" }).click();
  await merchantPage.getByText("UI-A-NEW").waitFor();

  // M-02 and M-04: each status view and date-filter empty state.
  const merchantStatusPaths = [
    ["action-needed", "UI-A-PAGE-26"],
    ["new", "UI-A-PAGE-26"],
    ["processing", "UI-A-PROCESSING"],
    ["preparation", "UI-A-PREPARATION"],
    ["out-for-delivery", "UI-A-DELIVERY"],
    ["completed", "UI-A-COMPLETED"],
    ["cancelled", "UI-A-CANCELLED"],
    ["rejected", "UI-A-REJECTED"],
    ["returned", "UI-A-RETURNED"],
  ];
  for (const [path, expectedOrder] of merchantStatusPaths) {
    await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/orders/${path}`);
    await merchantPage.getByText(expectedOrder).waitFor();
  }
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/orders`);
  // ق-472: every filter stands behind one button.
  const filters = merchantPage.getByTestId("orders-filters");
  assert.equal(await merchantPage.getByLabel("من تاريخ").count(), 0);
  await filters.click();
  await merchantPage.getByLabel("من تاريخ").fill("2100-01-01");
  await merchantPage.getByRole("button", { name: "اعرض النتائج" }).click();
  await merchantPage.getByText("لا توجد طلبات تطابق المرشحات الحالية.").waitFor();
  // ل-11: the empty list offers to clear what narrowed it.
  await merchantPage.getByTestId("orders-empty").getByTestId("empty-state-action").click();

  // ع-2: every status tab carries its count, and a finer filter narrows the list AND the counts
  // (no order here came through the counter, so «الكاشير» leaves nothing and «الكل» reads zero).
  await merchantPage.getByRole("button", { name: /^الكل [1-9١-٩][\d٠-٩,٬]*$/ }).waitFor();
  await filters.click();
  await merchantPage.getByTestId("orders-board-channel").selectOption("pos");
  await merchantPage.getByText("لا توجد طلبات تطابق المرشحات الحالية.").waitFor();
  await merchantPage.getByRole("button", { name: /^الكل [0٠]$/ }).waitFor();
  await merchantPage.getByTestId("orders-board-reset").click();
  await merchantPage.getByText("UI-A-PAGE-26").waitFor();

  // ل-10: the «N فلتر مطبَّق» chip counts what narrows the list and clears all of it at once.
  const appliedChip = merchantPage.getByTestId("applied-filters");
  await merchantPage.getByLabel("من تاريخ").fill("2000-01-01");
  await merchantPage.getByRole("button", { name: "اعرض النتائج" }).click();
  await filters.click();
  await merchantPage.getByTestId("orders-board-channel").selectOption("pos");
  await appliedChip.filter({ hasText: "٢ فلتر مطبَّق" }).waitFor();
  await appliedChip.click();
  await merchantPage.getByText("UI-A-PAGE-26").waitFor();
  await appliedChip.waitFor({ state: "detached" });
  assert.equal(await merchantPage.getByLabel("من تاريخ").inputValue(), "");
  // ل-10: «العرض» hides a column and sets the rows per page; both outlive a reload.
  const orderRows = merchantPage.getByTestId("order-row");
  assert.equal(await orderRows.count(), 25);
  await merchantPage.getByTestId("list-view").click();
  await merchantPage.getByTestId("list-col-customer").uncheck();
  await merchantPage.getByTestId("order-row-customer").first().waitFor({ state: "detached" });
  await merchantPage.getByTestId("list-page-size").selectOption("50");
  await merchantPage.waitForFunction(
    () => document.querySelectorAll('[data-testid="order-row"]').length > 25
  );
  await merchantPage.screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu"}/l10-orders-view.png`,
  });
  await merchantPage.reload();
  await merchantPage.getByText("UI-A-PAGE-26").waitFor();
  assert.ok((await orderRows.count()) > 25, "the page size is remembered");
  assert.equal(await merchantPage.getByTestId("order-row-customer").count(), 0);
  await filters.click();
  await merchantPage.getByTestId("list-view").click();
  await merchantPage.getByTestId("list-col-customer").check();
  await merchantPage.getByTestId("list-page-size").selectOption("25");
  await merchantPage.getByTestId("order-row-customer").first().waitFor();

  // ع-1: the merchant chooses the delivery stages he uses; the choice is the store's, so it
  // survives a reload.
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/settings/shipping`);
  const postponed = merchantPage.getByTestId("delivery-stage-postponed");
  await postponed.waitFor();
  assert.equal(await postponed.isChecked(), true, "every stage is in use until hidden");
  await postponed.click();
  await merchantPage.waitForFunction(
    () => !document.querySelector('[data-testid="delivery-stage-postponed"]')?.checked
  );
  await merchantPage.reload();
  await merchantPage.getByTestId("delivery-stage-prepared").waitFor();
  assert.equal(await merchantPage.getByTestId("delivery-stage-postponed").isChecked(), false);
  await merchantPage.getByTestId("delivery-stage-postponed").click();
  await merchantPage.waitForFunction(
    () => document.querySelector('[data-testid="delivery-stage-postponed"]')?.checked === true
  );

  // ج-10: the store's own couriers — a page of their own (ق-407), offered first at handover.
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/settings/couriers`);
  const couriersCard = merchantPage.getByTestId("store-couriers-card");
  const courierRows = couriersCard.getByTestId("courier-row");
  await couriersCard.getByLabel("اسم المندوب").fill("مندوب الكرخ");
  await couriersCard.getByLabel("هاتفه (اختياري)").fill("0770 111 2233");
  await couriersCard.getByTestId("courier-gov-Basra").check();
  await couriersCard.getByTestId("courier-save").click();
  await courierRows
    .filter({ hasText: "مندوب الكرخ" })
    .filter({ hasText: "+9647701112233" })
    .waitFor();
  await couriersCard.getByLabel("اسم المندوب").fill("مندوب بغداد");
  await couriersCard.getByTestId("courier-gov-Baghdad").check();
  await couriersCard.getByTestId("courier-save").click();
  await courierRows.filter({ hasText: "مندوب بغداد" }).filter({ hasText: "بغداد" }).waitFor();
  await couriersCard.screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu"}/j10-couriers.png`,
  });

  // ل-4: every settings screen carries the tab row of all of them; a tab keeps the store.
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/settings/pos`);
  const settingsTabs = merchantPage.getByRole("navigation", { name: "شاشات هذا القسم" });
  const here = settingsTabs.locator('[aria-current="page"]');
  assert.equal(await here.textContent(), "تفعيل الكاشير");
  await settingsTabs.getByRole("link", { name: "الدفع", exact: true }).click();
  await merchantPage.waitForURL(
    `${base}/merchant/stores/${storeA.slug}/dashboard/settings/payments`
  );
  await here.filter({ hasText: "الدفع" }).waitFor();
  const desktop = merchantPage.viewportSize();
  await merchantPage.setViewportSize({ width: 390, height: 800 });
  assert.ok(
    await merchantPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    "the tab row scrolls inside itself on a phone; the page does not"
  );
  await merchantPage.setViewportSize(desktop);

  // ج-8: the invoice customizer redraws its preview as the merchant types, and keeps the choice.
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/settings/invoice`);
  const preview = merchantPage.getByTestId("invoice");
  await merchantPage.getByLabel("سطر تحت اسم المتجر").fill("شكراً لتسوّقك معنا");
  await preview.getByText("شكراً لتسوّقك معنا").waitFor();
  await merchantPage.getByTestId("invoice-showQr").check();
  await preview.getByTestId("invoice-qr").waitFor();
  await merchantPage.getByRole("button", { name: "حفظ شكل الفاتورة" }).click();
  await merchantPage.getByText("حُفظ شكل الفاتورة.").waitFor();
  await merchantPage.reload();
  await merchantPage.getByTestId("invoice").getByText("شكراً لتسوّقك معنا").waitFor();
  assert.equal(await merchantPage.getByTestId("invoice-showQr").isChecked(), true);

  // ج-3: the late-order days live under «التوصيل», and the home page shows the late rate.
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/settings/shipping`);
  const baghdadDays = merchantPage.getByTestId("late-days-baghdadDays");
  assert.equal(await baghdadDays.inputValue(), "3");
  await baghdadDays.fill("4");
  await merchantPage.getByRole("button", { name: "حفظ المدّتين" }).click();
  await merchantPage.getByText("حُفظت مدّتا التأخّر").waitFor();
  await merchantPage.reload();
  await merchantPage.getByTestId("late-days-otherDays").waitFor();
  assert.equal(await baghdadDays.inputValue(), "4");
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard`);
  await merchantPage.getByTestId("home-kpi-latePercent").getByText("الطلبات المتأخّرة").waitFor();

  // ت-2: a group made on the customers screen, a customer put in it from their row, the chip
  // narrowing the list to that group, and the «×» taking them out again.
  // ق-316: he gave his birthday, so his row says it; the merchant acts on it himself.
  await prisma.customer.create({
    data: {
      storeId: storeA.id,
      fullName: "عميل خارج المجموعة",
      isGuest: true,
      birthDate: new Date("1990-06-15T00:00:00Z"),
    },
  });
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/customers`);
  await merchantPage.getByText("عميل خارج المجموعة").waitFor();
  await merchantPage
    .getByTestId("customer-birthday")
    .filter({ hasText: /عيد (الميلاد|ميلاده)/ })
    .waitFor();
  assert.equal(await merchantPage.getByTestId("customer-birthday").count(), 1, "only his row");
  await merchantPage.getByRole("button", { name: "إدارة المجموعات" }).click();
  await merchantPage.getByLabel("اسم مجموعة جديدة (مثل: كبار الزبائن)").fill("VIP");
  await merchantPage.getByRole("button", { name: "إضافة", exact: true }).click();
  const vipChip = merchantPage.getByTestId("customer-group-chip");
  await vipChip.filter({ hasText: "VIP · ٠" }).waitFor();
  const rowOfA = merchantPage
    .locator("div.rounded-2xl")
    .filter({ hasText: customerA.fullName })
    .filter({ has: merchantPage.getByTestId("customer-block") });
  // ع-10: a customer who bought shows his first purchase and the average; one who never did, neither.
  await rowOfA.getByTestId("customer-first-order").waitFor();
  assert.match(
    await rowOfA.getByTestId("customer-average-order").innerText(),
    /متوسّط الطلب: .+ د\.ع/
  );
  const outsiderRow = merchantPage
    .locator("div.rounded-2xl")
    .filter({ hasText: "عميل خارج المجموعة" })
    .filter({ has: merchantPage.getByTestId("customer-block") });
  assert.equal(await outsiderRow.getByTestId("customer-first-order").count(), 0);
  await rowOfA.getByLabel("+ مجموعة").selectOption({ label: "VIP" });
  await vipChip.filter({ hasText: "VIP · ١" }).waitFor();
  await vipChip.click();
  await merchantPage.getByText("عميل خارج المجموعة").waitFor({ state: "detached" });
  await merchantPage.getByText(customerA.fullName).waitFor();
  await merchantPage.getByRole("button", { name: "إخراج من «VIP»" }).click();
  await vipChip.filter({ hasText: "VIP · ٠" }).waitFor();
  // ت-2 activity: a shopper with no purchase is labelled so, and «معرّضون للفقد» narrows.
  await vipChip.click(); // the group chip toggles off, so the whole store is listed again
  await merchantPage.getByText("عميل خارج المجموعة").waitFor();
  const outsiderBadge = merchantPage
    .locator("div.rounded-2xl")
    .filter({ hasText: "عميل خارج المجموعة" })
    .filter({ has: merchantPage.getByTestId("customer-activity") })
    .getByTestId("customer-activity");
  assert.equal(await outsiderBadge.getAttribute("data-activity"), "prospect");
  const segments = merchantPage.getByRole("group", { name: "شرائح الزبائن" });
  await segments.getByRole("button", { name: "معرّضون للفقد" }).click();
  await merchantPage.getByText("لا يوجد زبائن ضمن هذه الشريحة.").waitFor();
  await merchantPage.getByTestId("customers-empty").getByTestId("empty-state-action").click();
  await merchantPage.getByText("عميل خارج المجموعة").waitFor();
  await segments.getByRole("button", { name: "المحتملون" }).click();
  await merchantPage.getByText("عميل خارج المجموعة").waitFor();
  // ل-10 on customers: the contact column hides; the chip counts segment + search, then clears.
  await merchantPage.getByTestId("list-view").click();
  await merchantPage.getByTestId("list-col-contact").uncheck();
  await merchantPage.getByTestId("customer-row-contact").first().waitFor({ state: "detached" });
  await merchantPage.getByLabel("البحث في الزبائن").fill("خارج");
  await merchantPage.getByRole("button", { name: "بحث", exact: true }).click();
  await merchantPage.getByTestId("applied-filters").filter({ hasText: "٢ فلتر مطبَّق" }).click();
  await merchantPage.getByText(customerA.fullName).waitFor();
  await merchantPage.getByTestId("applied-filters").waitFor({ state: "detached" });
  await merchantPage.getByTestId("list-col-contact").check();

  // ل-8: «كلّ الأقسام» opens every working screen on one sheet; a pick closes it and goes there.
  await merchantPage.getByTestId("top-all-sections").click();
  const sections = merchantPage.getByTestId("all-sections");
  await sections.waitFor();
  await sections.evaluate((node) =>
    Promise.all(
      node
        .closest("[role=dialog]")
        .getAnimations()
        .map((motion) => motion.finished)
    )
  );
  await merchantPage.screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu"}/phase8b-all-sections.png`,
  });
  await sections
    .getByTestId("all-sections-entry")
    .filter({ hasText: /^كلّ الطلبات$/ })
    .click();
  await merchantPage.waitForURL(/\/dashboard\/orders$/);
  await sections.waitFor({ state: "detached" });

  // ل-1/ل-2: «يحتاج متابعة» in the top bar lists what waits and leads to it; the menu's badge
  // on «يحتاج متابعة» shows the same number.
  await merchantPage.getByTestId("top-attention").click();
  const waiting = merchantPage.getByRole("menuitem", { name: /طلبات بحاجة لإجراء/ });
  const waitingCount = (await waiting.locator("span").textContent())?.trim();
  assert.match(waitingCount, /^[١-٩][٠-٩٬]*$/, `orders waiting: ${waitingCount}`);
  await waiting.click();
  await merchantPage.waitForURL(/\/dashboard\/orders\/action-needed$/);
  const aside = merchantPage.locator("aside");
  await aside.getByRole("button", { name: "الطلبات", exact: true }).click();
  const navBadge = aside.getByTestId("nav-attention-action-needed");
  assert.equal((await navBadge.textContent())?.trim(), waitingCount);

  // M-06, M-19, M-20, M-21: missing store context and cross-boundary UI states.
  await merchantPage.goto(`${base}/merchant/dashboard/orders`);
  await merchantPage.getByText("اختر متجراً من «متاجري» قبل قراءة الطلبات").waitFor();
  await merchantPage.goto(`${base}/merchant/stores/${storeB.slug}/dashboard/orders`);
  await merchantPage.getByText("ليست لديك صلاحية الوصول إلى هذه الطلبات.").waitFor();
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/orders/${orderB.id}`);
  await merchantPage.getByText("لم نجد هذا الطلب.").waitFor();
  // ق-171: the owner shell no longer draws for another identity. A merchant
  // who types its URL is sent to the owner login BEFORE any screen mounts —
  // the in-page refusal this used to wait for can no longer be reached.
  await merchantPage.goto(`${base}/platform/dashboard/orders`);
  await merchantPage.waitForURL(/\/platform\/login$/);

  // M-07 to M-18: detail, allowed actions, disallowed actions, final state, concurrency, and inventory stability.
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/orders/${newOrder.id}`);
  await merchantPage.getByText("بنود الطلب").waitFor();
  await merchantPage.getByText("منتج لقطة الطلب").waitFor();
  assert.equal(await merchantPage.getByRole("button", { name: "نقل إلى «جديدة»" }).count(), 0);
  await merchantPage.getByRole("button", { name: "نقل إلى «قيد المعالجة»" }).click();
  await merchantPage.getByRole("button", { name: "نقل إلى «قيد التجهيز»" }).waitFor();
  const invalidNew = await merchantPage.evaluate(
    async ({ slug, orderId }) => {
      const response = await fetch(`/api/merchant/stores/${slug}/orders/${orderId}/status`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ toStatus: "new", expectedVersion: 2 }),
      });
      return response.status;
    },
    { slug: storeA.slug, orderId: newOrder.id }
  );
  assert.equal(invalidNew, 422);
  await merchantPage.getByRole("button", { name: "نقل إلى «قيد التجهيز»" }).click();
  await merchantPage.getByRole("button", { name: "نقل إلى «قيد التوصيل»" }).waitFor();
  // ج-10: a Baghdad order offers the courier who covers Baghdad before the Basra one.
  await merchantPage.waitForFunction(
    () => document.querySelectorAll("#courier-suggestions option").length >= 2
  );
  const offered = await merchantPage
    .locator("#courier-suggestions option")
    .evaluateAll((options) => options.map((option) => option.value));
  assert.deepEqual(offered.slice(0, 2), ["مندوب بغداد", "مندوب الكرخ"]);
  // ع-5: the field starts with Baghdad's default courier; the merchant may clear it (as here).
  const courierField = merchantPage.getByLabel("شركة التوصيل");
  await merchantPage.waitForFunction(
    () => document.querySelector("input[list='courier-suggestions']")?.value === "مندوب بغداد"
  );
  await courierField.fill("");
  await merchantPage.getByRole("button", { name: "نقل إلى «قيد التوصيل»" }).click();
  await merchantPage.getByRole("button", { name: "نقل إلى «مكتملة»" }).waitFor();
  await merchantPage.getByRole("button", { name: "نقل إلى «مكتملة»" }).click();
  await merchantPage.getByTestId("confirm-accept").click();
  // See phase20a: «مرتجعة» is already offered at out_for_delivery, so it is a
  // false signal. Completion is what removes the «مكتملة» button.
  await merchantPage
    .getByRole("button", { name: "نقل إلى «مكتملة»" })
    .waitFor({ state: "detached" });
  await merchantPage.getByRole("button", { name: "نقل إلى «مرتجعة»" }).click();
  // ق-365: a return asks for its reason from the list before it goes.
  await merchantPage.getByTestId("return-reason-select").selectOption("defective");
  await merchantPage.getByTestId("return-reason-confirm").click();
  await merchantPage.getByText("هذه حالة نهائية؛ لا توجد انتقالات إضافية.").waitFor();
  await merchantPage.goto(
    `${base}/merchant/stores/${storeA.slug}/dashboard/orders/${deliveryOrder.id}`
  );
  assert.equal(await merchantPage.getByRole("button", { name: "إلغاء الطلب" }).count(), 0);
  const forbiddenDeliveryCancel = await merchantPage.evaluate(
    async ({ slug, orderId }) => {
      const response = await fetch(`/api/merchant/stores/${slug}/orders/${orderId}/status`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ toStatus: "cancelled", expectedVersion: 1 }),
      });
      return response.status;
    },
    { slug: storeA.slug, orderId: deliveryOrder.id }
  );
  assert.equal(forbiddenDeliveryCancel, 422);
  await merchantPage.goto(
    `${base}/merchant/stores/${storeA.slug}/dashboard/orders/${cancelledOrder.id}`
  );
  await merchantPage.getByText("هذه حالة نهائية؛ لا توجد انتقالات إضافية.").waitFor();

  const stalePage = await merchantPage.context().newPage();
  await stalePage.setViewportSize({ width: 1280, height: 800 });
  await stalePage.goto(
    `${base}/merchant/stores/${storeA.slug}/dashboard/orders/${concurrentOrder.id}`
  );
  await stalePage.getByRole("button", { name: "نقل إلى «قيد المعالجة»" }).waitFor();
  await merchantPage.goto(
    `${base}/merchant/stores/${storeA.slug}/dashboard/orders/${concurrentOrder.id}`
  );
  await merchantPage.getByRole("button", { name: "نقل إلى «قيد المعالجة»" }).click();
  await merchantPage.getByRole("button", { name: "نقل إلى «قيد التجهيز»" }).waitFor();
  await stalePage.getByRole("button", { name: "نقل إلى «قيد المعالجة»" }).click();
  await stalePage.getByText("تغيّر الطلب من جهاز أو نافذة أخرى.").waitFor();
  await stalePage.close();
  const stockAfter = await prisma.product.findUniqueOrThrow({
    where: { id: productA.id },
    select: { stockQuantity: true },
  });
  const movementsAfter = await prisma.inventoryMovement.count({
    where: { productId: productA.id },
  });
  assert.equal(stockAfter.stockQuantity, stockBefore.stockQuantity);
  assert.equal(movementsAfter, movementsBefore);

  // M-22: Customer identity remains outside all operational order views.
  const customerToken = await createTypedSession("customer", customerA.id);
  const customerOrders = await fetch(`${base}/api/merchant/stores/${storeA.slug}/orders`, {
    headers: { authorization: `Bearer ${customerToken}` },
  });
  assert.equal(customerOrders.status, 403);

  // O-01 to O-07: global read-only owner view, filters, detail/history, and unknown order state.
  const ownerContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const ownerPage = await ownerContext.newPage();
  await browserLogin(ownerPage, "platform", { email: ownerEmail, password: ownerPassword });
  // ق-254: «الوحدات» shows where store data lives — every store in the shared environment
  await ownerPage.goto(`${base}/platform/dashboard/modules`);
  await ownerPage.getByTestId("platform-data-cell-shared").waitFor();
  assert.match(
    await ownerPage.getByTestId("platform-data-cell-shared").innerText(),
    /مشتركة[\s\S]*متجر/,
    "the shared environment, with its store count"
  );
  // ق-487: a feature is chosen by its name, and no code of it reaches the owner's screens
  await ownerPage.goto(`${base}/platform/dashboard/services`);
  await ownerPage.getByTestId("services-tab").waitFor();
  const servicesText = await ownerPage.getByTestId("services-tab").innerText();
  assert.doesNotMatch(servicesText, /[a-z]+[._][a-z_]+/, "names alone, no codes");
  await ownerPage.getByTestId("tab-overrides").click();
  await ownerPage.getByTestId("override-scope").selectOption("platform");
  await ownerPage.getByTestId("override-subject").selectOption({ label: "بيان الشحنات" });
  await ownerPage.getByTestId("override-state").selectOption("AVAILABLE");
  await ownerPage.getByTestId("override-reason").fill("تجربة الاختيار بالاسم");
  await ownerPage.getByTestId("override-submit").click();
  await ownerPage.getByTestId("confirm-accept").click();
  const override = ownerPage.getByTestId("override-row").filter({ hasText: "بيان الشحنات" });
  await override.waitFor();
  assert.doesNotMatch(await override.innerText(), /delivery/, "the feature by its name");
  await override.getByTestId("override-revoke").click();
  await ownerPage.getByTestId("confirm-accept").click();
  await override.waitFor({ state: "detached" });
  await ownerPage.goto(`${base}/platform/dashboard/maintenance`);
  await ownerPage.getByTestId("window-affects").selectOption({ label: "الكاشير: كلها" });
  await ownerPage.getByRole("button", { name: "إزالة الكاشير" }).click();
  // platform review: the shell's session probe read only the status and left its body
  // unread, holding a connection open — no owner page ever went quiet
  await ownerPage.goto(`${base}/platform/dashboard/orders`, {
    waitUntil: "networkidle",
    timeout: 10000,
  });
  await ownerPage.getByText("UI-A-PAGE-26").waitFor();
  await ownerPage.getByText("UI-B-FOREIGN").waitFor();
  const ownerStatusPaths = [
    ["processing", "UI-A-PROCESSING"],
    ["fulfillment", "UI-A-PREPARATION"],
    ["out-for-delivery", "UI-A-DELIVERY"],
    ["completed", "UI-A-COMPLETED"],
    ["cancelled", "UI-A-CANCELLED"],
    ["returned", "UI-A-RETURNED"],
  ];
  for (const [path, expectedOrder] of ownerStatusPaths) {
    await ownerPage.goto(`${base}/platform/dashboard/orders/${path}`);
    await ownerPage.getByText(expectedOrder).waitFor();
  }
  await ownerPage.goto(`${base}/platform/dashboard/orders`);
  await ownerPage.getByTestId("orders-filters").click();
  await ownerPage.getByLabel("رابط المتجر").fill(storeB.slug);
  await ownerPage.getByRole("button", { name: "اعرض النتائج" }).click();
  await ownerPage.getByText("UI-B-FOREIGN").waitFor();
  assert.equal(await ownerPage.getByText("UI-A-NEW").count(), 0);
  await ownerPage.getByTestId("orders-filters").click();
  await ownerPage.getByRole("button", { name: "مسح", exact: true }).click();
  await ownerPage.getByText("UI-A-PAGE-26").waitFor();
  await ownerPage.getByLabel("رقم التاجر").fill(merchantA.merchant.id);
  const merchantFilterResponse = ownerPage.waitForResponse(
    (response) =>
      response.url().includes("/api/platform/orders?") &&
      new URL(response.url()).searchParams.get("merchantId") === merchantA.merchant.id &&
      response.request().method() === "GET"
  );
  await ownerPage.getByRole("button", { name: "اعرض النتائج" }).click();
  assert.equal((await merchantFilterResponse).status(), 200);
  await ownerPage.getByText("UI-A-PAGE-26").waitFor();
  await ownerPage.getByText("UI-B-FOREIGN").waitFor({ state: "hidden" });
  await ownerPage.getByTestId("applied-filters").click();
  await ownerPage.getByText("UI-A-PAGE-26").waitFor();
  await ownerPage.getByLabel("البحث برقم الطلب").fill("UI-A-NEW");
  // Wait for the FILTER RESPONSE before clicking, exactly as the merchantId
  // filter above already does. Waiting only for the text lets the click race the
  // re-render that the same filter triggers, and the row detaches mid-click.
  const orderNumberFilterResponse = ownerPage.waitForResponse(
    (response) =>
      response.url().includes("/api/platform/orders?") && response.request().method() === "GET"
  );
  await ownerPage.getByLabel("البحث برقم الطلب").press("Enter");
  assert.equal((await orderNumberFilterResponse).status(), 200);
  await ownerPage.getByText("UI-A-NEW").waitFor();
  await ownerPage.getByText("UI-A-NEW").first().click();
  await ownerPage.getByText("إشراف للقراءة فقط").waitFor();
  assert.equal(await ownerPage.getByText("تحديث حالة الطلب").count(), 0);
  await ownerPage.goto(`${base}/platform/dashboard/orders/${newOrder.id}/history`);
  await ownerPage.getByText("سجل الحالة").waitFor();
  await ownerPage.goto(`${base}/platform/dashboard/orders/00000000-0000-0000-0000-000000000000`);
  await ownerPage.getByText("لم نجد هذا الطلب.").waitFor();

  // U-01 to U-04: mobile navigation, keyboard focus, empty/error presentation, and active order navigation.
  await merchantPage.setViewportSize({ width: 390, height: 844 });
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/orders/processing`);
  await merchantPage.getByLabel("فتح القائمة").click();
  await merchantPage.getByLabel("تنقل لوحة التاجر").last().waitFor();
  const activeProcessingNav = merchantPage.locator('button[aria-current="page"]', {
    hasText: "قيد المعالجة",
  });
  assert.ok((await activeProcessingNav.count()) >= 1);
  await merchantPage.getByTestId("orders-filters").focus();
  assert.equal(
    await merchantPage
      .getByTestId("orders-filters")
      .evaluate((element) => document.activeElement === element),
    true
  );
  await ownerPage.setViewportSize({ width: 390, height: 844 });
  await ownerPage.goto(`${base}/platform/dashboard/orders`);
  await ownerPage.getByLabel("فتح القائمة").click();
  await ownerPage.getByLabel("التنقل الرئيسي").last().waitFor();
  // platform review: the finance screens' date range fitted a desktop only, 54px past a phone
  for (const [screen, ready] of [
    ["settlements", 'input[type="date"]'],
    ["financial-reports", 'input[type="date"]'],
    ["commissions", 'input[type="date"]'],
    ["platform-settings", "[data-testid=email-complaints]"],
  ]) {
    await ownerPage.goto(`${base}/platform/dashboard/${screen}`);
    await ownerPage.locator(ready).first().waitFor();
    const past = await ownerPage.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    assert.ok(past <= 1, `${screen}: ${past}px past a phone's width`);
  }
  // ج-1: the merchant writes an order down — a product from the search, a line discount, money
  // already received — and lands on it, with what the courier still collects under the total.
  // Last on purpose: a new order for store A would move the owner's paged lists above.
  const iqd = (value) => new Intl.NumberFormat("ar-IQ").format(value);
  await prisma.product.create({
    data: {
      storeId: storeA.id,
      sku: "MANUAL-001",
      name: "منتج الطلب اليدوي",
      priceIqd: 15000,
      stockQuantity: 4,
    },
  });
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/orders/manual`);
  await merchantPage.getByTestId("manual-order-fullName").fill("زبون الهاتف");
  await merchantPage.getByTestId("manual-order-phone").fill("07712345678");
  await merchantPage.getByTestId("manual-order-search").fill("الطلب اليدوي");
  await merchantPage.getByTestId("manual-order-pick").first().click();
  await merchantPage.getByTestId("manual-order-quantity").fill("2");
  await merchantPage.getByTestId("manual-order-discount").fill("1000");
  await merchantPage.getByTestId("manual-order-governorate").selectOption("Baghdad");
  await merchantPage.getByTestId("manual-order-line1").fill("الكرادة، شارع ٦٢");
  await merchantPage.getByTestId("manual-order-fee").fill("3000");
  await merchantPage.getByTestId("manual-order-received").fill("10000");
  await merchantPage.getByTestId("manual-order-method").selectOption("zaincash");
  const manualSummary = merchantPage.getByTestId("manual-order-summary");
  await manualSummary.getByText(iqd(32000)).waitFor(); // 30,000 − 1,000 + 3,000
  await manualSummary.getByText(iqd(22000)).waitFor(); // less the 10,000 received
  await merchantPage.getByTestId("manual-order-submit").click();
  await merchantPage.waitForURL(/\/dashboard\/orders\/[0-9a-f-]{36}$/);
  await merchantPage.getByTestId("order-received").getByText("زين كاش").waitFor();
  await merchantPage.getByTestId("order-remaining").getByText(iqd(22000)).waitFor();
  await merchantPage.getByText(`خصم ${iqd(1000)}`).waitFor();
  const manualOrder = await prisma.storeOrder.findFirstOrThrow({
    where: { storeId: storeA.id, source: "manual" },
  });
  assert.equal(manualOrder.totalIqd, 32000);
  assert.equal(manualOrder.paymentStatus, "partially_paid");
  // ق-319: a pre-order capped at one refuses two; he is told, and overrides it on purpose.
  await prisma.product.create({
    data: {
      storeId: storeA.id,
      sku: "MANUAL-CAP",
      name: "حجز مسبق محدود",
      priceIqd: 5000,
      isPreorder: true,
      preorderCap: 1,
    },
  });
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/orders/manual`);
  await merchantPage.getByTestId("manual-order-fullName").fill("زبون الحجز");
  await merchantPage.getByTestId("manual-order-phone").fill("07712345679");
  await merchantPage.getByTestId("manual-order-search").fill("حجز مسبق محدود");
  await merchantPage.getByTestId("manual-order-pick").first().click();
  await merchantPage.getByTestId("manual-order-quantity").fill("2");
  await merchantPage.getByTestId("manual-order-governorate").selectOption("Baghdad");
  await merchantPage.getByTestId("manual-order-line1").fill("الكرادة، شارع ٦٢");
  await merchantPage.getByTestId("manual-order-fee").fill("3000");
  await merchantPage.getByTestId("manual-order-submit").click();
  await merchantPage.getByText(/بقي من الحجز المسبق/).waitFor();
  await merchantPage.getByTestId("manual-order-over-cap").getByRole("button").click();
  await merchantPage.waitForURL(/\/dashboard\/orders\/[0-9a-f-]{36}$/);
  const overCap = await prisma.orderStatusEvent.findFirstOrThrow({
    where: { storeId: storeA.id, note: { contains: "تجاوز سقف الحجز" } },
  });
  assert.equal(overCap.toStatus, "new", "the override is the order's first entry");

  // م-1: the merchant switches the ad landing template on; a guest on a phone opens the
  // product, sees the floating «اطلب الآن», fills the inline form — and the order holds this
  // product alone, though he had put another one in his cart first.
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/settings/storefront`);
  await merchantPage.getByTestId("landing-mode-all").click();
  await merchantPage
    .getByTestId("landing-mode-all")
    .and(merchantPage.locator('[aria-checked="true"]'))
    .waitFor();
  const advertised = await prisma.product.create({
    data: {
      storeId: storeA.id,
      sku: "LANDING-001",
      name: "منتج الإعلان",
      priceIqd: 20000,
      stockQuantity: 5,
    },
  });
  await prisma.deliveryRate.upsert({
    where: { storeId_governorate: { storeId: storeA.id, governorate: "Baghdad" } },
    create: { storeId: storeA.id, governorate: "Baghdad", amountIqd: 4000, isEnabled: true },
    update: { amountIqd: 4000, isEnabled: true },
  });
  await prisma.store.update({
    where: { id: storeA.id },
    data: { trustBadges: ["cod", "nationwide"] },
  });
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const guestPage = await guestContext.newPage();
  await guestPage.goto(`${base}/store/${storeA.slug}/products/${productA.id}`);
  await guestPage.getByTestId("landing-floating").waitFor();
  const browsed = await guestContext.request.post(`${base}/api/store/${storeA.slug}/cart/items`, {
    headers: { origin: base },
    data: { productId: productA.id, quantity: 1 },
  });
  assert.equal(browsed.status(), 200, await browsed.text());
  await guestPage.goto(`${base}/store/${storeA.slug}/products/${advertised.id}`);
  await guestPage.getByTestId("landing-floating").click();
  await guestPage.getByTestId("landing-fullName").fill("ضيف الإعلان");
  await guestPage.getByTestId("landing-phone").fill("07801234567");
  await guestPage.getByTestId("landing-governorate").selectOption("Baghdad");
  await guestPage.getByTestId("landing-city").fill("بغداد");
  await guestPage.getByTestId("landing-fullAddress").fill("المنصور، شارع ١٤ رمضان");
  await guestPage.getByTestId("landing-total").getByText(iqd(24000)).waitFor();
  await guestPage.getByTestId("landing-trust").getByText("الدفع عند الاستلام").waitFor();
  await guestPage.screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu"}/phase8b-landing.png`,
  });
  await guestPage.getByTestId("landing-submit").click();
  await guestPage.getByTestId("order-review-confirm").click();
  await guestPage.waitForURL(/\/account\/orders\/[0-9a-f-]{36}$/);
  const landingOrder = await prisma.storeOrder.findFirstOrThrow({
    where: { storeId: storeA.id, customerName: "ضيف الإعلان" },
    include: { items: true },
  });
  assert.deepEqual(
    landingOrder.items.map((item) => item.productId),
    [advertised.id],
    "the advertised product alone"
  );
  assert.equal(landingOrder.totalIqd, 24000);
  const pastLanding = await guestPage.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  assert.ok(pastLanding <= 1, `landing page: ${pastLanding}px past a phone's width`);
  await guestContext.close();

  // ك-5: tagged «توصيل مجاني», the page says so and the form's total carries no fee — and the
  // order the server writes matches it.
  await prisma.product.update({ where: { id: advertised.id }, data: { tags: ["free_delivery"] } });
  const freeContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const freePage = await freeContext.newPage();
  await freePage.goto(`${base}/store/${storeA.slug}/products/${advertised.id}`);
  await freePage.getByTestId("free-delivery-badge").waitFor();
  await freePage.getByTestId("landing-fullName").fill("ضيف التوصيل المجاني");
  await freePage.getByTestId("landing-phone").fill("07801234568");
  await freePage.getByTestId("landing-governorate").selectOption("Baghdad");
  await freePage.getByTestId("landing-city").fill("بغداد");
  await freePage.getByTestId("landing-fullAddress").fill("المنصور، شارع ١٤ رمضان");
  await freePage.getByTestId("landing-total").getByText(iqd(20000)).waitFor();
  await freePage.getByTestId("landing-fee").getByText("توصيل مجاني").waitFor();
  await freePage.screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu"}/free-delivery-landing.png`,
  });
  await freePage.getByTestId("landing-submit").click();
  await freePage.getByTestId("order-review-confirm").click();
  await freePage.waitForURL(/\/account\/orders\/[0-9a-f-]{36}$/);
  const freeOrder = await prisma.storeOrder.findFirstOrThrow({
    where: { storeId: storeA.id, customerName: "ضيف التوصيل المجاني" },
  });
  assert.deepEqual([freeOrder.deliveryFeeIqd, freeOrder.totalIqd], [0, 20000]);
  await freeContext.close();

  // م-4: the merchant makes a bundle of two products from the catalog search; a shopper opens
  // its link on a phone, adds it whole, and the cart and the checkout take the saving off.
  for (const [sku, name, priceIqd] of [
    ["BUNDLE-001", "عطر الحزمة", 10000],
    ["BUNDLE-002", "صابون الحزمة", 6000],
  ])
    await prisma.product.create({
      data: { storeId: storeA.id, sku, name, priceIqd, stockQuantity: 5 },
    });
  // ل-11: a search that matched nothing offers to clear it.
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/products`);
  await merchantPage.getByTestId("product-list-filter").fill("لا منتج بهذا الاسم");
  const productsEmpty = merchantPage.getByTestId("products-empty");
  await productsEmpty.getByTestId("empty-state-action").click();
  await merchantPage.getByText("عطر الحزمة").first().waitFor();
  assert.equal(await productsEmpty.count(), 0);
  // ل-10 on the products list: the status filter narrows the whole store, the chip counts it and
  // clears it; «العرض» hides a card field and sets the page size, and both outlive a reload.
  await prisma.product.create({
    data: { storeId: storeA.id, sku: "FILTER-DRAFT", name: "مسودّة الفلتر", priceIqd: 1000 },
  });
  await prisma.product.updateMany({
    where: { storeId: storeA.id, sku: "FILTER-DRAFT" },
    data: { isActive: false, publishedAt: null },
  });
  await merchantPage.getByTestId("product-filter-status").selectOption("draft");
  await merchantPage.getByText("مسودّة الفلتر").waitFor();
  await merchantPage.getByText("عطر الحزمة").waitFor({ state: "detached" });
  const productChip = merchantPage.getByTestId("applied-filters");
  await productChip.filter({ hasText: "١ فلتر مطبَّق" }).click();
  await merchantPage.getByText("عطر الحزمة").first().waitFor();
  assert.equal(await merchantPage.getByTestId("product-filter-status").inputValue(), "");
  await merchantPage.getByTestId("list-view").click();
  await merchantPage.getByTestId("list-col-pricing").uncheck();
  await merchantPage.getByTestId("product-pricing-BUNDLE-001").waitFor({ state: "detached" });
  await merchantPage.getByTestId("list-page-size").selectOption("25");
  await merchantPage.screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu"}/l10-products-view.png`,
  });
  await merchantPage.reload();
  await merchantPage.getByText("عطر الحزمة").first().waitFor();
  assert.equal(await merchantPage.getByTestId("product-pricing-BUNDLE-001").count(), 0);
  await merchantPage.getByTestId("list-view").click();
  assert.equal(await merchantPage.getByTestId("list-page-size").inputValue(), "25");
  await merchantPage.getByTestId("list-col-pricing").check();
  await merchantPage.getByTestId("list-page-size").selectOption("100");
  await merchantPage.getByTestId("product-pricing-BUNDLE-001").waitFor();
  await prisma.product.deleteMany({ where: { storeId: storeA.id, sku: "FILTER-DRAFT" } });
  await merchantPage.goto(`${base}/merchant/stores/${storeA.slug}/dashboard/products/bundles`);
  await merchantPage.getByTestId("bundle-new").click();
  await merchantPage.getByTestId("bundle-name").fill("حزمة العناية");
  await merchantPage.getByTestId("bundle-price").fill("13000");
  for (const name of ["عطر الحزمة", "صابون الحزمة"]) {
    await merchantPage.getByTestId("bundle-search").fill(name);
    await merchantPage.getByTestId("bundle-pick").first().click();
  }
  await merchantPage.getByText(`يوفّر الزبون ${iqd(3000)} د.ع`).waitFor();
  await merchantPage.getByTestId("bundle-save").click();
  await merchantPage.getByTestId("bundle-row-حزمة العناية").waitFor();
  const bundle = await prisma.productBundle.findFirstOrThrow({
    where: { storeId: storeA.id, name: "حزمة العناية" },
  });
  const shopperContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const shopperPage = await shopperContext.newPage();
  await shopperPage.goto(`${base}/store/${storeA.slug}/bundles/${bundle.id}`);
  await shopperPage.getByTestId("bundle-page-saving").getByText(iqd(3000)).waitFor();
  assert.equal(await shopperPage.getByTestId("bundle-page-item").count(), 2);
  const pastBundle = await shopperPage.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  assert.ok(pastBundle <= 1, `bundle page: ${pastBundle}px past a phone's width`);
  await shopperPage.screenshot({
    path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu"}/phase8b-bundle.png`,
  });
  await shopperPage.getByTestId("bundle-page-add").click();
  await shopperPage.waitForURL(/\/cart$/);
  await shopperPage.getByTestId("cart-bundle-saving").getByText(iqd(3000)).waitFor();
  await shopperPage.getByTestId("cart-total").getByText(iqd(13000)).waitFor();
  await shopperPage.getByTestId("cart-checkout").click();
  await shopperPage.waitForURL(/\/checkout$/);
  await shopperPage.getByTestId("cart-bundle-saving").getByText("حزمة العناية").waitFor();
  await shopperContext.close();

  const artifactsDir = process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu";
  fs.mkdirSync(artifactsDir, { recursive: true });
  await merchantPage.screenshot({
    path: `${artifactsDir}/phase8b-merchant-orders.png`,
    fullPage: true,
  });
  await ownerPage.screenshot({ path: `${artifactsDir}/phase8b-owner-orders.png`, fullPage: true });
  await browser.close();

  console.log(
    JSON.stringify(
      {
        scenarios: { merchant: "M-01–M-22", owner: "O-01–O-07", usability: "U-01–U-04" },
        orders: {
          storeA: storeA.slug,
          storeB: storeB.slug,
          completedToReturned: newOrder.id,
          concurrency: concurrentOrder.id,
        },
        browserScreenshots: [
          `${artifactsDir}/phase8b-merchant-orders.png`,
          `${artifactsDir}/phase8b-owner-orders.png`,
        ],
        stockInvariant: {
          before: stockBefore.stockQuantity,
          after: stockAfter.stockQuantity,
          movementsBefore,
          movementsAfter,
        },
      },
      null,
      2
    )
  );
} finally {
  web.kill("SIGTERM");
  await prisma.$disconnect();
}
