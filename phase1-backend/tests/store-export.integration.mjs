/**
 * Ideas study ح-6 — the store's full copy, one ZIP (ق-122: «أين بياناتي إن غادرت؟»).
 *
 *   1. The owner downloads a ZIP every unzip opens (CRCs checked) with the six files.
 *   2. customers.csv carries the customer, his phone, his order count and completed total;
 *      ledger.csv the completed order's entry; orders.csv and reviews.csv their rows.
 *   3. A name typed as a formula is defused in the sheet (CWE-1236), as in every export.
 *   4. A staff member — even one granted «settings.manage» — is refused: the owner only.
 *   5. Another merchant reaches nothing.
 *   6. The product pictures are inside (images/ + images.csv), and «استعادة من نسخة» brings the
 *      missing products and their pictures back: previewed first, added once, never twice, and
 *      a file that is not an intact Codiq copy is refused whole.
 *
 * Run: pnpm store-export:test
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { ownStaffPassword } from "./helpers/own-staff-password.js";
import { startMotoBucket, TINY_PNG } from "./helpers/moto-bucket.mjs";

const testId = `sexp-${Date.now()}`;
const bucket = await startMotoBucket(4607, `codiq-${testId}`);
const digits = String(Date.now()).slice(-6);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "store-export-test-secret-only-not-for-production"
);
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
const { zipFiles } = await import("../src/services/export/zip.ts");

async function upload(path, token, field, bytes, name, type) {
  await clearLimits();
  const form = new FormData();
  form.append(field, new Blob([bytes], { type }), name);
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { origin: base, authorization: `Bearer ${token}` },
    body: form,
  });
  return { status: response.status, payload: await response.json().catch(() => null) };
}
const restore = (slug, token, bytes, dryRun) =>
  upload(
    `/merchant/stores/${slug}/export/restore${dryRun ? "?dryRun=true" : ""}`,
    token,
    "file",
    bytes,
    "copy.zip",
    "application/zip"
  );

async function download(slug, token) {
  await clearLimits();
  const response = await fetch(`${base}/merchant/stores/${slug}/export/full.zip`, {
    headers: { authorization: `Bearer ${token}` },
  });
  return {
    status: response.status,
    type: response.headers.get("content-type"),
    disposition: response.headers.get("content-disposition"),
    bytes: Buffer.from(await response.arrayBuffer()),
  };
}

const storeIds = [];
try {
  const storeOf = async (tag, n) => {
    const store = await merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+9647${n}${String(Date.now()).slice(-8)}`,
      password: "StoreExport!2026",
    });
    storeIds.push(store.id);
    return store;
  };
  const a = await storeOf("a", 7);
  const b = await storeOf("b", 8);
  await prisma.deliveryRate.create({
    data: { storeId: a.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: {
      storeId: a.id,
      sku: `${testId}-P`,
      name: "قميص قطن",
      priceIqd: 10000,
      stockQuantity: 9,
    },
  });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });
  const pictured = await upload(
    `/merchant/stores/${a.slug}/catalog/products/${product.id}/images`,
    a.token,
    "images",
    TINY_PNG,
    "shirt.png",
    "image/png"
  );
  assert.equal(pictured.status, 201, JSON.stringify(pictured.payload));

  // A guest order from a customer whose «name» is a formula, carried through to completed.
  const phone = `07716${digits}`;
  const shopper = cookieBrowser(base);
  await clearLimits();
  const added = await shopper.request(`/store/${a.slug}/cart/items`, {
    method: "POST",
    body: { variantId: variant.id, quantity: 1 },
  });
  await clearLimits();
  const placed = await shopper.request(`/store/${a.slug}/checkout/guest`, {
    method: "POST",
    headers: { "idempotency-key": `${testId}-1` },
    body: {
      cartVersion: added.payload.cart.version,
      fullName: "=HYPERLINK(1)",
      phone,
      address: {
        recipientName: "مستلم",
        fullAddress: "الكرادة، شارع ٦٢",
        city: "بغداد",
        governorate: "Baghdad",
        phoneContact: phone,
      },
      paymentMethodCode: "cod",
    },
  });
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  const order = placed.payload.order;
  const ordersPath = `/merchant/stores/${a.slug}/orders/${order.id}`;
  for (const toStatus of ["processing", "preparation", "out_for_delivery", "completed"]) {
    const current = await request(ordersPath, { token: a.token });
    const moved = await request(`${ordersPath}/status`, {
      method: "POST",
      token: a.token,
      body: { toStatus, expectedVersion: current.payload.order.version },
    });
    assert.equal(moved.status, 200, `${toStatus}: ${JSON.stringify(moved.payload)}`);
  }

  // ق-321: what else the copy brings back — an empty category tree, a coupon, the settings.
  const call = (path, method, body) => request(path, { method, token: a.token, body });
  const parent = await call(`/merchant/stores/${a.slug}/catalog/categories`, "POST", {
    name: "إكسسوارات",
  });
  assert.equal(parent.status, 201, JSON.stringify(parent.payload));
  const child = await call(`/merchant/stores/${a.slug}/catalog/categories`, "POST", {
    name: "ساعات",
    parentCategoryId: parent.payload.category.id,
  });
  assert.equal(child.status, 201, JSON.stringify(child.payload));
  const coupon = await call(`/merchant/stores/${a.slug}/marketing/coupons`, "POST", {
    code: "WELCOME10",
    kind: "percent",
    percentOff: 10,
    minSubtotalIqd: 5000,
  });
  assert.equal(coupon.status, 201, JSON.stringify(coupon.payload));
  const look = await call(`/merchant/stores/${a.slug}/storefront`, "PUT", {
    headline: "أهلاً بكم",
    themeFont: "cairo",
  });
  assert.equal(look.status, 200, JSON.stringify(look.payload));
  await prisma.store.update({
    where: { id: a.id },
    data: { returnWindowDays: 10, lateAfterDaysOther: 6 },
  });

  // ---------- 1. the owner's ZIP ----------
  const zip = await download(a.slug, a.token);
  assert.equal(zip.status, 200, zip.bytes.toString().slice(0, 300));
  assert.equal(zip.type, "application/zip");
  assert.match(zip.disposition, /attachment; filename="codiq-.*\.zip"/);
  const dir = mkdtempSync(path.join(tmpdir(), "store-export-"));
  writeFileSync(path.join(dir, "copy.zip"), zip.bytes);
  execFileSync("unzip", ["-tq", "copy.zip"], { cwd: dir }); // every CRC checks out
  execFileSync("unzip", ["-q", "copy.zip", "-d", "out"], { cwd: dir });
  const out = path.join(dir, "out");
  assert.deepEqual(readdirSync(out).sort(), [
    "README.txt",
    "categories.csv",
    "coupons.csv",
    "customers.csv",
    "images",
    "images.csv",
    "ledger.csv",
    "orders.csv",
    "products.csv",
    "reviews.csv",
    "settings.json",
  ]);
  const read = (name) => readFileSync(path.join(out, name), "utf8").replace(/^\uFEFF/, "");
  const rows = (name) => read(name).trim().split("\r\n");

  // ---------- 2 & 3. what each sheet says ----------
  const customers = rows("customers.csv");
  assert.equal(
    customers[0],
    "full_name,phone,email,guest,active,created_at,orders,completed_orders_total_iqd"
  );
  assert.equal(customers.length, 2);
  const cells = customers[1].split(",");
  assert.equal(cells[0], "'=HYPERLINK(1)", "the formula is defused");
  assert.ok(cells[1].endsWith(digits), "his phone");
  assert.deepEqual(cells.slice(-2), ["1", String(order.totalIqd)]);
  const ledger = rows("ledger.csv");
  assert.equal(ledger.length, 2, "one entry for the completed order");
  assert.ok(ledger[1].includes(order.orderNumber));
  assert.ok(read("orders.csv").includes(order.orderNumber));
  assert.ok(read("products.csv").includes(`${testId}-P`));
  assert.equal(rows("reviews.csv").length, 1, "the header, no reviews yet");
  assert.ok(read("README.txt").includes("customers.csv"));
  // ---------- 6. the pictures, and restoring from the copy ----------
  assert.deepEqual(rows("images.csv"), ["product_sku,file", `${testId}-P,images/1.webp`]);
  const picture = readFileSync(path.join(out, "images", "1.webp"));
  assert.equal(picture.subarray(8, 12).toString(), "WEBP", "the stored picture itself");
  // Into store B, which has none of it: the preview says what will come, and writes nothing.
  const preview = await restore(b.slug, b.token, zip.bytes, true);
  assert.equal(preview.status, 200, JSON.stringify(preview.payload));
  assert.deepEqual(
    [preview.payload.newProducts, preview.payload.skippedProducts, preview.payload.images],
    [1, 0, 1]
  );
  assert.deepEqual(
    [preview.payload.newCategories, preview.payload.newCoupons, preview.payload.settings],
    [2, 1, ["storefront", "orders"]],
    "ق-321: the preview names the categories, the coupons and the settings that would change " +
      "(the invoice and loyalty sections already say what store B says)"
  );
  const inB = () =>
    prisma.product.findMany({ where: { storeId: b.id }, include: { images: true } });
  assert.equal((await inB()).length, 0, "the preview wrote nothing");
  const restored = await restore(b.slug, b.token, zip.bytes, false);
  assert.equal(restored.status, 201, JSON.stringify(restored.payload));
  assert.deepEqual([restored.payload.createdProducts, restored.payload.imagesAdded], [1, 1]);
  const [copy] = await inB();
  assert.deepEqual([copy.sku, copy.name, copy.images.length], [`${testId}-P`, "قميص قطن", 1]);
  const bCategories = await prisma.productCategory.findMany({
    where: { storeId: b.id, deletedAt: null },
    include: { parent: true },
  });
  const watches = bCategories.find((row) => row.name === "ساعات");
  assert.equal(watches?.parent?.name, "إكسسوارات", "ق-321: the tree comes back with its parents");
  const bCoupon = await prisma.coupon.findFirstOrThrow({ where: { storeId: b.id } });
  assert.deepEqual(
    [bCoupon.code, bCoupon.kind, bCoupon.percentOff, bCoupon.minSubtotalIqd],
    ["WELCOME10", "percent", 10, 5000]
  );
  const bStore = await prisma.store.findUniqueOrThrow({ where: { id: b.id } });
  assert.deepEqual(
    [bStore.headline, bStore.themeFont, bStore.returnWindowDays, bStore.lateAfterDaysOther],
    ["أهلاً بكم", "cairo", 10, 6],
    "ق-321: the store's settings are the copy's again"
  );
  assert.notEqual(bStore.name, "متجر أ", "…but never its name or identity");
  assert.deepEqual(
    [restored.payload.createdCategories, restored.payload.createdCoupons],
    [2, 1]
  );
  // Again: everything is already there, so nothing is added twice.
  const again = await restore(b.slug, b.token, zip.bytes, false);
  assert.equal(again.status, 201, JSON.stringify(again.payload));
  assert.deepEqual(
    [again.payload.createdProducts, again.payload.skippedProducts, again.payload.imagesAdded],
    [0, 1, 0]
  );
  assert.deepEqual(
    [again.payload.createdCategories, again.payload.createdCoupons],
    [0, 0],
    "ق-321: categories and coupons the store has are left as they are"
  );
  assert.equal((await inB())[0].images.length, 1);
  // Not a copy, not a ZIP, or a ZIP whose bytes were changed: refused, nothing written.
  const notCopy = await restore(
    b.slug,
    b.token,
    zipFiles([{ name: "x.txt", data: Buffer.from("x") }])
  );
  assert.equal(notCopy.payload?.error?.code, "RESTORE_NOT_A_COPY");
  // A copy whose product rows are broken: the whole restore is refused, rows named.
  const brokenRows = await restore(
    b.slug,
    b.token,
    zipFiles([
      {
        name: "products.csv",
        data: Buffer.from(
          "product_sku,product_name,variant_sku,price_iqd\r\n" +
            `${testId}-BAD,منتج,${testId}-BAD-1,not-a-price\r\n`
        ),
      },
    ])
  );
  assert.equal(brokenRows.status, 422, JSON.stringify(brokenRows.payload));
  assert.equal(brokenRows.payload.error.code, "CSV_VALIDATION_FAILED");
  assert.ok(brokenRows.payload.error.validation.errors.length > 0, "the rows are named");
  const garbage = await restore(b.slug, b.token, Buffer.from("not a zip at all"));
  assert.equal(garbage.payload?.error?.code, "RESTORE_BAD_ZIP");
  const doctored = Buffer.from(zip.bytes);
  doctored[30 + "products.csv".length + 8] ^= 0xff; // past the name: products.csv's bytes
  const tampered = await restore(b.slug, b.token, doctored, false);
  assert.equal(tampered.status, 422, JSON.stringify(tampered.payload));
  assert.equal((await inB()).length, 1);

  // ---------- 4. staff, even with settings.manage: refused ----------
  const staffEmail = `${testId}.staff@codiq.test`;
  const staffMade = await request(`/merchant/stores/${a.slug}/team`, {
    method: "POST",
    token: a.token,
    body: {
      email: staffEmail,
      displayName: "موظف التصدير",
      temporaryPassword: "store-export-temp-password",
      roleCode: "store_staff",
    },
  });
  assert.equal(staffMade.status, 201, JSON.stringify(staffMade.payload));
  await ownStaffPassword(base, a.slug, staffEmail, "store-export-temp-password");
  const granted = await request(
    `/merchant/stores/${a.slug}/team/${staffMade.payload.membership.id}/overrides`,
    {
      method: "PUT",
      token: a.token,
      body: { overrides: [{ permissionCode: "settings.manage", effect: "allow" }] },
    }
  );
  assert.equal(granted.status, 200, JSON.stringify(granted.payload));
  await clearLimits();
  const staffLogin = await request(`/auth/staff/stores/${a.slug}/login`, {
    method: "POST",
    body: { email: staffEmail, password: "store-export-temp-password" },
  });
  assert.equal(staffLogin.status, 200, JSON.stringify(staffLogin.payload));
  const asStaff = await download(a.slug, staffLogin.payload.accessToken);
  assert.equal(asStaff.status, 403, asStaff.bytes.toString());
  const staffRestore = await restore(a.slug, staffLogin.payload.accessToken, zip.bytes, true);
  assert.equal(staffRestore.status, 403, JSON.stringify(staffRestore.payload));

  // ---------- 5. another merchant ----------
  const asStranger = await download(a.slug, b.token);
  assert.ok([403, 404].includes(asStranger.status), String(asStranger.status));
  const strangerRestore = await restore(a.slug, b.token, zip.bytes, true);
  assert.ok([403, 404].includes(strangerRestore.status), String(strangerRestore.status));

  console.log("store-export: ok");
} finally {
  server.close();
  await prisma.$disconnect();
  bucket.stop();
}
