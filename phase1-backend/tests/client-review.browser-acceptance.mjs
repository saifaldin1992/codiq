/**
 * Platform review 3, the client half — what an automated review of the screens found, each
 * seen in a real browser:
 *
 *   1. The legal page: a link to the same page without `?version` kept the old version, and a
 *      line «##» or «-» typed alone showed as text.
 *   2. The owner's legal editor: the server trims, the screen did not, so after publishing the
 *      button stayed live and a second press made an identical version; and switching tabs
 *      dropped unsaved edits without a word.
 *   3. Stock movements: a merchant's note «__proto__» was looked up on a plain object and broke
 *      the panel.
 *   4. Checkout: points all inside their return window offered «0 points worth 0 dinar» with a
 *      dead input.
 *   5. The finance report: a page of older entries asked for one period and arriving after the
 *      period changed was merged into the new report.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";

const port = 3298;
const base = `http://127.0.0.1:${port}`;
const runId = `crv${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");

const { web } = startWebServer({ port, dbUrl, env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" } });
const legalBefore = (await prisma.legalDocument.findMany({ select: { id: true } })).map(
  (row) => row.id
);
const storeIds = [];
let browser;

async function signedInPage(path, email, password, landing) {
  const page = await (
    await browser.newContext({ viewport: { width: 1280, height: 900 } })
  ).newPage();
  await page.goto(`${base}${path}`);
  await page.locator('input[name="identifier"], input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page.keyboard.press("Enter");
  await page.waitForURL(landing, { timeout: 20000 });
  return page;
}

try {
  await waitUntilUp(`${base}/api/health`);
  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );

  // ── 1. the public legal page ─────────────────────────────────────────────
  const latest = await prisma.legalDocument.findFirst({
    where: { kind: "terms" },
    orderBy: { version: "desc" },
  });
  const v = (latest?.version ?? 0) + 1;
  const author = { kind: "terms", title: `شروط ${runId}`, authorLabel: "اختبار" };
  await prisma.legalDocument.create({
    data: { ...author, version: v, body: `النسخة القديمة ${runId}` },
  });
  await prisma.legalDocument.create({
    data: {
      ...author,
      version: v + 1,
      body: `النسخة الجديدة ${runId}\n\n##\n- \nسطر أخير\n\nقبل الفاصل\n##\nبعد الفاصل`,
    },
  });
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`${base}/legal/terms?version=${v}`);
  await visitor.getByText(`النسخة القديمة ${runId}`).waitFor();
  await visitor.locator("nav").getByRole("link", { name: "شروط الاستخدام" }).click();
  await visitor.getByText(`النسخة الجديدة ${runId}`).waitFor({ timeout: 10000 });
  const lines = (await visitor.locator("article").innerText()).split("\n").map((l) => l.trim());
  assert.ok(!lines.includes("##") && !lines.includes("-"), "an empty head or bullet is not text");
  assert.ok(lines.includes("قبل الفاصل"), "an empty head still ends the paragraph before it");
  // A version that does not exist, reached in-app: the tab must not keep the last one's title.
  await visitor.evaluate(() => {
    history.pushState(null, "", "/legal/terms?version=99999");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await visitor.getByText(/غير موجودة|تعذّر/).waitFor();
  assert.equal(await visitor.title(), "شروط الاستخدام", "the tab names the page, not v+1");

  // ── 2. the owner's legal editor ──────────────────────────────────────────
  const ownerEmail = `${runId}.owner@codiq.test`;
  const ownerPassword = "OwnerReview123!Strong";
  const registered = await fetch(`${base}/api/auth/platform/register`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ email: ownerEmail, password: ownerPassword, displayName: "مالك" }),
  });
  assert.ok([200, 201].includes(registered.status), `owner register ${registered.status}`);
  const owner = await signedInPage("/platform/login", ownerEmail, ownerPassword, /dashboard/);
  owner.on("dialog", (dialog) => void dialog.accept());
  await owner.goto(`${base}/platform/dashboard/legal`);
  const body = owner.getByTestId("legal-body");
  await body.waitFor();
  await body.fill(`نص منشور من المحرّر ${runId} بطول كافٍ للنشر.\n\n`);
  await owner.getByTestId("legal-publish").click();
  await owner.getByText(/نُشرت النسخة/).waitFor();
  assert.ok(
    await owner.getByTestId("legal-publish").isDisabled(),
    "after publishing, nothing is left to publish"
  );
  // Published, but the reload after it failed: still nothing left to publish.
  await owner.route("**/api/platform/legal", (route) =>
    route.request().method() === "GET" ? route.fulfill({ status: 503, json: {} }) : route.fallback()
  );
  await body.fill(`نسخة ثانية ${runId} بطول كافٍ للنشر.`);
  await owner.getByTestId("legal-publish").click();
  await owner.getByText(/نُشرت النسخة/).waitFor();
  await owner.waitForTimeout(300);
  assert.ok(await owner.getByTestId("legal-publish").isDisabled(), "no second identical version");
  await owner.unroute("**/api/platform/legal");
  await body.fill(`مسودة لم تُنشر ${runId}`);
  owner.removeAllListeners("dialog");
  let asked = null;
  owner.once("dialog", (dialog) => {
    asked = dialog.message();
    void dialog.dismiss();
  });
  await owner.getByTestId("legal-tab-privacy").click();
  await owner.waitForTimeout(300);
  assert.match(asked ?? "", /لم تُنشر/, "switching tabs with unsaved edits asks first");
  assert.equal(await body.inputValue(), `مسودة لم تُنشر ${runId}`, "the draft is still there");
  const leaving = new Promise((resolve) => owner.once("dialog", (d) => resolve(d.type())));
  await owner.close({ runBeforeUnload: true });
  assert.equal(
    await Promise.race([leaving, new Promise((r) => setTimeout(() => r("none"), 3000))]),
    "beforeunload",
    "closing the tab with unsaved edits asks first"
  );

  // ── 3–5. the merchant and his shopper ────────────────────────────────────
  const email = `${runId}@codiq.test`;
  const password = "ClientReview!2026Strong";
  const reg = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone: `+96478${digits}2`.slice(0, 14),
    email,
    password,
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: reg.payload.account.id,
      name: `متجر ${runId}`,
      slug: runId,
      defaultSubdomain: runId,
    },
  });
  storeIds.push(store.id);
  const product = await prisma.product.create({
    data: { storeId: store.id, sku: `${runId}-P`, name: "منتج", priceIqd: 5000, stockQuantity: 9 },
  });
  await prisma.inventoryMovement.create({
    data: { storeId: store.id, productId: product.id, delta: 1, reason: "__proto__" },
  });
  const merchant = await signedInPage(
    "/merchant/login",
    email,
    password,
    /\/merchant\/stores\/[^/]+\/dashboard/
  );
  const crashes = [];
  merchant.on("pageerror", (error) => crashes.push(String(error)));
  await merchant.goto(`${base}/merchant/stores/${runId}/dashboard/products/inventory`);
  await merchant.getByText("__proto__").waitFor({ timeout: 15000 });
  assert.deepEqual(crashes, [], "a note that names a prototype key is shown as typed");

  // 5. a page of older entries for one period, arriving after the period changed
  const entry = (id, orderNumber) => ({
    id,
    entryType: "order_completed",
    subtotalIqd: 1000,
    deliveryFeeIqd: 0,
    commissionIqd: 20,
    commissionBps: 200,
    createdAt: new Date().toISOString(),
    store: { slug: runId, name: "متجر" },
    order: { orderNumber },
  });
  const totals = { ordersCount: 1, subtotalIqd: 1000, deliveryFeeIqd: 0, commissionIqd: 20 };
  const held = new Map();
  const hold = (key) => new Promise((resolve) => held.set(key, resolve));
  const release = (key) => held.get(key)?.();
  let holdNext = false;
  await merchant.route("**/api/merchant/finance/report?**", async (route) => {
    const url = new URL(route.request().url());
    const from = url.searchParams.get("from");
    if (url.searchParams.get("cursor")) {
      await hold("older");
      return route.fulfill({ json: { totals, entries: [entry("e-old", "OLD-PAGE")] } });
    }
    if (holdNext) {
      holdNext = false;
      await hold("slow");
    }
    return route.fulfill({
      json: { totals, entries: [entry(`e-${from}`, `FIRST-${from}`)], nextCursor: "page-2" },
    });
  });
  const crashCount = crashes.length;
  await merchant.goto(`${base}/merchant/stores/${runId}/dashboard/orders/settlements`);
  const more = merchant.getByTestId("merchant-finance-more");
  const dayBefore = (day, n) => {
    const date = new Date(`${day}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() - n);
    return date.toISOString().slice(0, 10);
  };
  const fromField = merchant.locator('input[type="date"]').first();
  const today = await fromField.inputValue();

  // 5a. an older page asked for, then the same period refreshed: the page is not appended twice
  await more.click();
  await merchant.getByRole("button", { name: "تحديث" }).click();
  await merchant.waitForTimeout(500);
  release("older");
  await merchant.waitForTimeout(800);
  assert.equal(await merchant.getByText("OLD-PAGE").count(), 0, "a page of a reloaded report");

  // 5b. a page asked for, then the period changed
  await more.click();
  await fromField.fill(dayBefore(today, 3));
  await merchant.waitForTimeout(800);
  release("older");
  await merchant.waitForTimeout(800);
  assert.equal(await merchant.getByText("OLD-PAGE").count(), 0, "a page of the previous period");

  // 5c. two period changes, the first answering last
  holdNext = true;
  await fromField.fill(dayBefore(today, 5));
  await merchant.waitForTimeout(300);
  await fromField.fill(dayBefore(today, 40));
  await merchant.waitForTimeout(800);
  release("slow");
  await merchant.waitForTimeout(800);
  assert.equal(await more.count(), 1, "the newer period's report stands, with its more button");

  // 5d. a cleared date field
  await fromField.fill("");
  await merchant.getByText("اختر تاريخ البداية والنهاية.").waitFor();
  assert.equal(crashes.length, crashCount, "clearing a date does not crash the dashboard");

  // 4. points all inside their return window
  const shopper = await (await browser.newContext()).newPage();
  const registeredShopper = await shopper.request.post(
    `${base}/api/store/${runId}/account/register`,
    {
      headers: { origin: base },
      data: {
        phone: `+96479${digits}3`.slice(0, 14),
        password: "ShopperReview!2026",
        fullName: "زبون",
        email: `${runId}.shopper@codiq.test`,
      },
    }
  );
  assert.equal(registeredShopper.status(), 201, await registeredShopper.text());
  const added = await shopper.request.post(`${base}/api/store/${runId}/cart/items`, {
    headers: { origin: base },
    data: { productId: product.id, quantity: 1 },
  });
  assert.equal(added.status(), 200, await added.text());
  await shopper.route(`**/api/store/${runId}/account/loyalty?**`, (route) =>
    route.fulfill({
      json: {
        enabled: true,
        balance: 300,
        spendable: 0,
        lots: [{ points: 300, pointValueIqd: 10 }],
        spendableLots: [],
        pending: 300,
        pendingReleaseAt: null,
      },
    })
  );
  await shopper.goto(`${base}/store/${runId}/checkout`);
  const pendingNote = shopper.getByTestId("loyalty-pending");
  await pendingNote.waitFor({ timeout: 15000 });
  assert.match((await pendingNote.innerText()).trim(), /^لديك/, "the note is a whole sentence");
  assert.equal(
    await shopper.getByLabel(/النقاط المصروفة/).count(),
    0,
    "no points box offering nothing to spend"
  );

  console.log(JSON.stringify({ suite: "client-review", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.legalDocument.deleteMany({ where: { id: { notIn: legalBefore } } });
  for (const id of storeIds) await prisma.store.delete({ where: { id } }).catch(() => undefined);
  await prisma.$disconnect();
}
