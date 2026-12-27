/**
 * Marketplace M7b in a real browser: a support ticket end to end.
 *
 *   phone: on a delivered order the shopper opens a ticket with a picture; he
 *   cannot reply yet. desktop: the store reads it (with the picture) and
 *   answers. phone: «ردود جديدة», he replies. desktop: the store answers and
 *   marks it solved. phone: «هل حُلّت مشكلتك؟ نعم» closes it. desktop: the
 *   owner finds it among the closed tickets.
 */
import { signInThroughUi } from "./helpers/market-shopper.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { chromium, devices } from "playwright";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer } from "./helpers/web-server.mjs";
import { pictureIn } from "./helpers/market-fields.mjs";

const port = 3284;
const s3Port = 4595;
const base = `http://127.0.0.1:${port}`;
const runId = `m7tui${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const phone = `077${digits}7`.slice(0, 11);
const bucket = `codiq-${runId}`;
const png = Buffer.from(
  "89504e470d0a1a0a0000000d494844520000000200000002080600000072b60d240000000970485973000003e8000003e801b57b526b000000114944415408d763e0d10bfb0fc20c300600322c063d26facb460000000049454e44ae426082",
  "hex"
);
const picture = join(mkdtempSync(join(tmpdir(), "codiq-ticket-")), "broken.png");
writeFileSync(picture, png);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { transitionOrderStatus } = await import("../src/services/order-lifecycle.service.ts");

const s3Env = {
  PRODUCT_S3_ENDPOINT: `http://127.0.0.1:${s3Port}`,
  PRODUCT_S3_BUCKET: bucket,
  PRODUCT_S3_ACCESS_KEY_ID: "S3RVER",
  PRODUCT_S3_SECRET_ACCESS_KEY: "S3RVER",
  PRODUCT_S3_REGION: "us-east-1",
  PRODUCT_S3_FORCE_PATH_STYLE: "true",
};
const moto = spawn("moto_server", ["-H", "127.0.0.1", "-p", String(s3Port)], { stdio: "ignore" });
for (let attempt = 0; attempt < 40; attempt += 1) {
  try {
    await fetch(`http://127.0.0.1:${s3Port}`);
    break;
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  if (attempt === 39) throw new Error("Moto S3-compatible test server did not start.");
}
await new S3Client({
  endpoint: s3Env.PRODUCT_S3_ENDPOINT,
  region: "us-east-1",
  forcePathStyle: true,
  credentials: { accessKeyId: "S3RVER", secretAccessKey: "S3RVER" },
}).send(new CreateBucketCommand({ Bucket: bucket }));

const { web } = startWebServer({
  port,
  dbUrl,
  env: {
    ...s3Env,
    CODIQ_ALLOW_OWNER_REGISTRATION: "true",
  },
});
async function waitFor(url) {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

let browser;
const storeIds = [];
const summary = {};
try {
  await waitFor(`${base}/api/health`);
  await prisma.storefrontRateLimit.deleteMany({
    where: {
      OR: [
        { scope: { startsWith: "market_register" } },
        { scope: { startsWith: "market_ticket" } },
        { scope: { startsWith: "ticket_upload" } },
      ],
    },
  });
  const ownerEmail = `${runId}.owner@codiq.test`;
  const ownerPassword = "OwnerPass123!Strong";
  const registerOwner = await fetch(`${base}/api/auth/platform/register`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ email: ownerEmail, password: ownerPassword, displayName: "مالك" }),
  });
  assert.ok([200, 201].includes(registerOwner.status));
  const merchantEmail = `${runId}@codiq.test`;
  const merchantPassword = "MarketTicketsUi!2026";
  const registered = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone: `+96475${digits}3`.slice(0, 14),
    email: merchantEmail,
    password: merchantPassword,
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const merchantId = registered.payload.account.id;
  const store = await prisma.store.create({
    data: {
      merchantId,
      name: `عطور ${runId}`,
      slug: `${runId}-a`,
      defaultSubdomain: `${runId}-a`,
      marketStatus: "listed",
      marketStatusAt: new Date(),
      marketListedAt: new Date(),
    },
  });
  storeIds.push(store.id);
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const perfume = await prisma.product.create({
    data: {
      ...{ storeId: store.id, images: pictureIn(store.id) },
      sku: `${runId}-1`,
      name: `عطر ${runId}`,
      priceIqd: 25000,
      stockQuantity: 10,
    },
  });

  browser = await chromium.launch(
    process.env.CODIQ_CHROMIUM_PATH ? { executablePath: process.env.CODIQ_CHROMIUM_PATH } : {}
  );
  const page = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));

  await page.goto(`${base}/market/account`);
  await signInThroughUi(page, prisma, phone);
  await page.getByTestId("market-account-name").waitFor();
  const shopper = await prisma.shopper.findUniqueOrThrow({
    where: { phoneNormalized: `+964${phone.slice(1)}` },
  });
  const karrada = await prisma.district.findFirstOrThrow({
    where: { governorateKey: "Baghdad", nameAr: "الكرادة" },
  });
  const address = await prisma.shopperAddress.create({
    data: {
      shopperId: shopper.id,
      label: "البيت",
      recipientName: "سارة",
      phoneNormalized: shopper.phoneNormalized,
      phoneVerifiedAt: new Date(),
      governorateKey: "Baghdad",
      districtId: karrada.id,
      addressLine: "شارع ٦٢",
      isDefault: true,
    },
  });
  const orderId = await page.evaluate(
    async ({ productId, slug, addressId, key }) => {
      await fetch("/api/market/cart/items", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId, quantity: 1 }),
      });
      const response = await fetch(`/api/market/checkout/${slug}`, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key },
        body: JSON.stringify({ addressId }),
      });
      const body = await response.json();
      if (!body.order) throw new Error(`checkout failed: ${JSON.stringify(body)}`);
      return body.order.id;
    },
    {
      productId: perfume.id,
      slug: store.slug,
      addressId: address.id,
      key: `${runId}-order-1-idempotency`,
    }
  );
  for (const toStatus of ["processing", "preparation", "out_for_delivery", "completed"]) {
    const { version } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: orderId } });
    await transitionOrderStatus(store.id, { kind: "merchant", id: merchantId }, orderId, {
      toStatus,
      expectedVersion: version,
    });
  }

  // ── the shopper opens it from the order ─────────────────────────────────────
  await page.goto(`${base}/market/orders/${orderId}`);
  await page.getByTestId("market-order-ticket-new").click();
  await page.getByTestId("market-ticket-type-damaged").click();
  await page.getByTestId("market-ticket-subject").fill("زجاجة مكسورة");
  await page.getByTestId("market-ticket-description").fill("وصل العطر والزجاجة مكسورة من الأسفل.");
  await page.getByTestId("market-ticket-files").setInputFiles(picture);
  await page.getByTestId("market-ticket-submit").click();
  await page.getByTestId("market-ticket-page").waitFor();
  assert.match(await page.getByTestId("market-ticket-status").innerText(), /فُتحت/);
  await page.getByTestId("market-ticket-hint").waitFor();
  assert.equal(
    await page.getByTestId("market-ticket-reply").count(),
    0,
    "no reply before support answers"
  );
  const ticket = await prisma.supportTicket.findFirstOrThrow({ where: { orderId } });
  assert.equal(
    await prisma.supportTicketAttachment.count({ where: { ticketId: ticket.id } }),
    1,
    "the picture went with it"
  );
  summary.opened = true;

  // ── the store answers ───────────────────────────────────────────────────────
  const merchant = await (
    await browser.newContext({ viewport: { width: 1280, height: 900 } })
  ).newPage();
  merchant.on("pageerror", (error) => errors.push(`merchant: ${error}`));
  await merchant.goto(`${base}/merchant/login`);
  await merchant.getByLabel("البريد الإلكتروني أو رقم الهاتف").fill(merchantEmail);
  await merchant.getByLabel("كلمة المرور", { exact: true }).fill(merchantPassword);
  await merchant.getByRole("button", { name: "تسجيل الدخول" }).click();
  await merchant.waitForURL((url) =>
    url.pathname.startsWith(`/merchant/stores/${store.slug}/dashboard`)
  );
  await merchant.goto(`${base}/merchant/stores/${store.slug}/dashboard/orders/support-tickets`);
  await merchant.getByTestId(`support-ticket-row-${ticket.id}`).click();
  await merchant.getByTestId("support-ticket-detail").waitFor();
  await merchant.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('[data-testid="support-ticket-detail"] img')).some(
        (img) => img.complete && img.naturalWidth > 0
      ),
    null,
    { timeout: 15000 }
  );
  await merchant.getByTestId("support-ticket-reply").fill("نعتذر جدّاً، هل الغطاء سليم؟");
  await merchant.getByTestId("support-ticket-send").click();
  await merchant.waitForFunction(() =>
    /بانتظار ردّك/.test(
      document.querySelector('[data-testid="support-ticket-status"]')?.textContent ?? ""
    )
  );
  summary.storeAnswered = true;

  // ── the shopper replies ─────────────────────────────────────────────────────
  await page.goto(`${base}/market/tickets`);
  await page.getByTestId(`market-ticket-new-${ticket.id}`).waitFor();
  await page.getByTestId(`market-ticket-${ticket.id}`).click();
  await page.getByTestId("market-ticket-reply").fill("نعم الغطاء سليم، الزجاجة فقط.");
  await page.getByTestId("market-ticket-send").click();
  await page.waitForFunction(() =>
    /قيد المعالجة/.test(
      document.querySelector('[data-testid="market-ticket-status"]')?.textContent ?? ""
    )
  );
  summary.shopperReplied = true;

  // ── solved ──────────────────────────────────────────────────────────────────
  await merchant.reload();
  await merchant.getByTestId(`support-ticket-row-${ticket.id}`).click();
  await merchant.getByTestId("support-ticket-reply").fill("سنرسل لك عطراً بديلاً غداً.");
  await merchant.getByTestId("support-ticket-send-resolve").click();
  await merchant.waitForFunction(() =>
    /حُلّت/.test(document.querySelector('[data-testid="support-ticket-status"]')?.textContent ?? "")
  );
  await page.reload();
  await page.getByTestId("market-ticket-confirm-yes").click();
  await page.waitForFunction(() =>
    /مغلقة/.test(document.querySelector('[data-testid="market-ticket-status"]')?.textContent ?? "")
  );
  assert.equal(
    await page.getByTestId("market-ticket-reply").count(),
    0,
    "no reply on a closed ticket"
  );
  summary.closed = true;

  // ── the owner sees it ───────────────────────────────────────────────────────
  const owner = await (
    await browser.newContext({ viewport: { width: 1280, height: 900 } })
  ).newPage();
  owner.on("pageerror", (error) => errors.push(`owner: ${error}`));
  await owner.goto(`${base}/platform/login`);
  await owner.locator('input[name="email"]').fill(ownerEmail);
  await owner.locator('input[name="password"]').fill(ownerPassword);
  await owner.getByRole("button", { name: "تسجيل الدخول" }).click();
  await owner.waitForURL(/\/platform\/dashboard/);
  await owner.goto(`${base}/platform/dashboard/market-support`);
  await owner.getByTestId("support-tickets-platform").waitFor();
  await owner.getByRole("button", { name: "مغلقة" }).click();
  await owner.getByTestId(`support-ticket-row-${ticket.id}`).click();
  await owner.getByTestId("support-ticket-detail").getByText("سنرسل لك عطراً بديلاً غداً.").waitFor();
  summary.owner = true;

  // ── ل-6: the store verifies its identity; the owner sees the photo and approves ──
  await prisma.store.update({
    where: { id: store.id },
    data: { identityDueAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000 - 60_000) },
  });
  await merchant.goto(`${base}/merchant/stores/${store.slug}/dashboard/settings/market`);
  await merchant.getByTestId("identity-standing").getByText("بقي ١٠ يوماً").waitFor();
  await merchant.getByTestId("identity-kind").selectOption("national_id");
  await merchant.getByTestId("identity-number").fill("199012345678");
  await merchant.getByTestId("identity-image").setInputFiles(picture);
  await merchant.getByTestId("identity-send").click();
  await merchant.getByTestId("identity-standing").getByText("قيد المراجعة").waitFor();
  await owner.goto(`${base}/platform/dashboard/identity`);
  const request = owner.getByTestId(`identity-request-${store.slug}`);
  await request.getByText("199012345678").waitFor();
  await owner.waitForFunction(
    (slug) =>
      document.querySelector(`[data-testid="identity-request-${slug}"] img`)?.naturalWidth > 0,
    store.slug,
    { timeout: 15000 }
  );
  await request.getByTestId("identity-approve").click();
  await request.waitFor({ state: "detached" });
  await owner.getByTestId("identity-filter-verified").click();
  await owner.getByTestId(`identity-store-${store.slug}`).waitFor();
  const verifiedStore = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  assert.ok(verifiedStore.identityVerifiedAt, "the store is verified");
  assert.equal(
    await prisma.storeIdentityRequest.count({
      where: { storeId: store.id, objectKey: { not: null } },
    }),
    0,
    "no document kept"
  );
  await merchant.reload();
  await merchant.getByTestId("identity-standing").getByText("موثَّق الهويّة").waitFor();
  assert.equal(await merchant.getByTestId("identity-send").count(), 0, "no form once verified");
  // ق-434: the owner verifies a store he knows himself, once he has said yes
  await prisma.store.update({
    where: { id: store.id },
    data: {
      identityVerifiedAt: null,
      identityVerifiedByOwnerId: null,
      identityDocumentKind: null,
    },
  });
  await owner.getByTestId("identity-filter-unverified").click();
  await owner.getByTestId(`identity-verify-${store.slug}`).click();
  await owner.getByTestId("confirm-dialog").getByText("بلا وثيقة؟").waitFor();
  await owner.getByTestId("confirm-accept").click();
  await owner.getByTestId(`identity-store-${store.slug}`).waitFor({ state: "detached" });
  await merchant.reload();
  await merchant.getByTestId("identity-standing").getByText("(بلا وثيقة)").waitFor();
  summary.identity = true;

  // ── ك-3: the owner adds a brand with a logo; the store links its own to it; the market page ──
  const brandSlug = `${runId}-musk`;
  await owner.goto(`${base}/platform/dashboard/brands`);
  await owner.getByTestId("platform-brand-name").fill(`Musk ${runId}`);
  await owner.getByTestId("platform-brand-slug").fill(brandSlug);
  await owner.getByTestId("platform-brand-submit").click();
  await owner.getByTestId(`platform-brand-${brandSlug}`).waitFor();
  await owner.getByTestId(`platform-brand-logo-${brandSlug}`).setInputFiles(picture);
  await owner.locator(`[data-testid="platform-brand-${brandSlug}"] img`).waitFor();
  await merchant.goto(`${base}/merchant/stores/${store.slug}/dashboard/products/brands`);
  await merchant.getByTestId("brand-name").fill(`musk ${runId}`);
  await merchant.getByTestId("brand-add").click();
  await merchant.getByTestId("brand-market-accept").click();
  await merchant.getByTestId("brand-market-linked").waitFor();
  const ownBrand = await prisma.storeBrand.findFirstOrThrow({ where: { storeId: store.id } });
  await prisma.product.update({ where: { id: perfume.id }, data: { brandId: ownBrand.id } });
  await page.goto(`${base}/market/p/${perfume.id}`);
  await page.getByTestId("market-product-brand").click();
  await page.waitForURL(`${base}/market/brand/${brandSlug}`);
  await page.getByTestId("market-brand-page").getByText(`Musk ${runId}`).waitFor();
  await page.getByTestId("market-brand-products").getByText(perfume.name).waitFor();
  summary.brands = true;

  // ── ل-13: on «الأساسية» (starter) the bundles stay on screen, greyed, under «ترقية» to the plans ──
  const starter = await prisma.plan.findUniqueOrThrow({ where: { code: "starter" } });
  await prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { planId: starter.id },
  });
  await merchant.goto(`${base}/merchant/stores/${store.slug}/dashboard/products/bundles`);
  const gate = merchant.getByTestId("plan-gate-bundles");
  await gate.getByText("ليست في باقتك").waitFor();
  assert.equal(await gate.locator("fieldset[disabled]").count(), 1, "the bundles sit greyed");
  if (process.env.CODIQ_TEST_ARTIFACTS_DIR) {
    await merchant.screenshot({ path: `${process.env.CODIQ_TEST_ARTIFACTS_DIR}/plan-gate.png` });
  }
  await gate.getByTestId("plan-gate-upgrade").click();
  await merchant.getByTestId("plan-row-bundles").waitFor();
  summary.planGate = true;

  // ── ع-13: a published testimonial reaches the landing page, beside the questions ──
  await owner.goto(`${base}/platform/dashboard/testimonials`);
  await owner.getByTestId("testimonial-authorName").fill(`${runId} أمّ علي`);
  await owner.getByTestId("testimonial-storeName").fill("عطور الكرادة");
  await owner
    .getByTestId("testimonial-quote")
    .fill("صارت طلبات الإعلان تصلني مرتّبة بأرقام الزبائن.");
  await owner.getByTestId("testimonial-published").check();
  await owner.getByTestId("testimonial-save").click();
  await owner.getByTestId("testimonial-row").getByText(`${runId} أمّ علي`).waitFor();
  await page.goto(`${base}/`);
  await page.getByTestId("home-testimonials").getByText(`${runId} أمّ علي`).waitFor();
  await page.getByTestId("home-faq").getByText("هل أحتاج بطاقة ائتمان لأبدأ؟").click();
  for (const section of ["home-problems", "home-testimonials", "home-faq"]) {
    const shown = page.getByTestId(section);
    await shown.scrollIntoViewIfNeeded();
    await page.waitForTimeout(900); // the sections reveal as they scroll in
    const dir = process.env.CODIQ_TEST_ARTIFACTS_DIR;
    if (dir) await shown.screenshot({ path: `${dir}/${section}.png` });
  }
  summary.landing = true;

  // ── ق-327: a real visitor's phone sends its speed (no cookie, no name); the owner reads it ──
  // Automation is not a visitor, so the collector stays silent under it — this context poses as one.
  await prisma.webVitalSample.deleteMany({ where: { surface: "market" } });
  const visitor = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
  await visitor.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false })
  );
  await visitor.goto(`${base}/market`, { waitUntil: "load" });
  await visitor.waitForTimeout(1500); // the collector starts after load and reads the buffer
  const cookiesBefore = (await visitor.context().cookies()).map((cookie) => cookie.name).sort();
  await visitor.goto("about:blank"); // pagehide: the beacon goes
  let marketSamples = [];
  for (let attempt = 0; attempt < 40 && marketSamples.length === 0; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    marketSamples = await prisma.webVitalSample.findMany({ where: { surface: "market" } });
  }
  assert.ok(marketSamples.length > 0, "the visitor's beacon reached the database");
  assert.ok(marketSamples.every((sample) => sample.device === "mobile"));
  assert.ok(marketSamples.some((sample) => sample.metric === "TTFB"));
  const cookiesAfter = (await visitor.context().cookies()).map((cookie) => cookie.name).sort();
  assert.deepEqual(cookiesAfter, cookiesBefore, "measuring set no cookie");
  await owner.goto(`${base}/platform/dashboard/vitals`);
  await owner.getByTestId("vitals-row").filter({ hasText: "السوق" }).first().waitFor();
  summary.vitals = marketSamples.map((sample) => sample.metric).sort();

  // ── م-2/م-3: a colour and a font in «هوية متجري» → the preview → the storefront wears it ──
  const { storePalette } = await import("../../shared/storefront/theme.ts");
  const rose = storePalette("#c2417a").day["--codiq-accent"];
  await merchant.goto(`${base}/merchant/stores/${store.slug}/dashboard/settings/look`);
  const editor = merchant.getByTestId("store-look");
  await editor.getByTestId("look-colour-rose").click();
  await editor.getByTestId("look-font-tajawal").click();
  const preview = merchant.getByTestId("look-preview");
  assert.equal(
    await preview.evaluate((el) => el.style.getPropertyValue("--codiq-accent")),
    rose,
    "the phone frame takes the look before it is saved"
  );
  const shots = process.env.CODIQ_TEST_ARTIFACTS_DIR;
  if (shots) await editor.screenshot({ path: `${shots}/store-theme-editor.png` });
  const [put] = await Promise.all([
    merchant.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/look")),
    editor.getByTestId("look-save").click(),
  ]);
  assert.equal(put.status(), 200, await put.text());
  const saved = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  assert.deepEqual([saved.themeAccent, saved.themeFont], ["#c2417a", "tajawal"]);
  await page.goto(`${base}/store/${store.slug}`);
  await page.waitForFunction(
    (want) =>
      getComputedStyle(document.documentElement).getPropertyValue("--codiq-accent").trim() === want,
    rose
  );
  // ق-326: the store's font comes from our own origin, and the face is really there to draw with.
  await page.waitForFunction(
    () =>
      Array.from(document.fonts).some(
        (face) => face.family.replace(/["']/g, "") === "Tajawal" && face.status === "loaded"
      ),
    null,
    { timeout: 10_000 }
  );
  if (shots) await page.screenshot({ path: `${shots}/store-theme-storefront.png` });
  await page.goto(`${base}/market`);
  assert.equal(await page.locator("style[data-store-theme]").count(), 0, "the market is ours");
  summary.storeTheme = true;

  assert.deepEqual(errors, [], "no script errors");
  console.log(
    JSON.stringify({ suite: "market-support-browser", status: "passed", summary }, null, 2)
  );
} finally {
  // A pending identity request would block the next run's upload for the same store.
  const pending = { storeId: { in: storeIds }, status: "pending" };
  await prisma.storeIdentityRequest.deleteMany({ where: pending }).catch(() => undefined);
  await prisma.platformBrand.deleteMany({ where: { slug: { startsWith: runId } } }).catch(() => {});
  const ours = { authorName: { startsWith: runId } };
  await prisma.platformTestimonial.deleteMany({ where: ours }).catch(() => {});
  await prisma.store
    .updateMany({
      where: { id: { in: storeIds } },
      data: { marketStatus: "unlisted", marketStatusAt: new Date() },
    })
    .catch(() => undefined);
  await browser?.close();
  await killTree(web);
  await killTree(moto);
  await prisma.$disconnect();
}
