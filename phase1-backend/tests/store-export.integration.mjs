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
 *   7. ق-429: the copy is whole — delivery rates, collections, costs, bundles, addresses, order
 *      history, the team and the rest are inside, each with its rows — and the delivery rates and
 *      the collections come back with a restore.
 *   9. A picture the copy cannot hold is judged by its row, before it is read; it and one that is
 *      no longer stored are passed over, and the read-me names both.
 *  10. Two copies a day; a copy that failed is not one of them.
 *  11. ق-454: a product comes back with every detail its sheets have — its options' costs and
 *      colours and its add-ons too — and the store's bundles after the products. One that sells codes comes
 *      back stopped with no stock, and the preview says so; so does one whose details the
 *      product's own screens would refuse.
 *   8. ق-428: nothing of a copy is left on the server's disk once its request ends.
 *
 * Run: pnpm store-export:test
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CopyObjectCommand } from "@aws-sdk/client-s3";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { ownStaffPassword } from "./helpers/own-staff-password.js";
import { closeCodes, openCodes } from "./helpers/codes-switch.mjs";
import { startMotoBucket, TINY_PNG } from "./helpers/moto-bucket.mjs";

const testId = `sexp-${Date.now()}`;
const bucket = await startMotoBucket(4607, `codiq-${testId}`);
const digits = String(Date.now()).slice(-6);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "store-export-test-secret-only-not-for-production"
);
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
const { writeZip } = await import("../src/services/export/zip.ts");
const { exportImages } = await import("../src/services/export/images.ts");
const scratch = mkdtempSync(path.join(tmpdir(), "store-export-"));
// A temporary directory of this run alone: what is left in it is what this run left.
process.env.TMPDIR = scratch;
const work = path.join(tmpdir(), "codiq-work");
const onDisk = () => (existsSync(work) ? readdirSync(work) : []);
let made = 0;
/** A ZIP of a few small files, as the copy's own writer makes one. */
async function zipOf(files) {
  const at = path.join(scratch, `made-${(made += 1)}.zip`);
  await writeZip(at, async (zip) => {
    for (const [name, data] of Object.entries(files)) await zip.add(name, Buffer.from(data));
  });
  return readFileSync(at);
}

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

async function download(slug, token, { fresh = true } = {}) {
  if (fresh) await clearLimits();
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
  await prisma.store.update({ where: { id: a.id }, data: { freeDeliveryFromIqd: 40000 } });
  await prisma.deliveryRate.create({
    data: { storeId: b.id, governorate: "Baghdad", amountIqd: 9000 },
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
  });
  assert.equal(look.status, 200, JSON.stringify(look.payload));
  await prisma.store.update({
    where: { id: a.id },
    data: {
      ...{ returnWindowDays: 10, lateAfterDaysOther: 6, themeFont: "cairo" },
      ...{ minOrderIqd: 15000, askOrderNote: true },
    },
  });

  // ق-429: a row of each other thing the store keeps.
  const customer = await prisma.customer.findFirstOrThrow({ where: { storeId: a.id } });
  await prisma.variantCost.create({
    data: { storeId: a.id, variantId: variant.id, costIqd: 6500 },
  });
  await prisma.productVariant.update({
    where: { id: variant.id },
    data: { swatch: "#cc2200", quantityNote: "حبتان في العلبة" },
  });
  const brand = await prisma.storeBrand.create({ data: { storeId: a.id, name: "دجلة" } });
  await prisma.product.update({
    where: { id: product.id },
    data: { brandId: brand.id, tags: ["original"] },
  });
  await prisma.productAddon.create({
    data: { storeId: a.id, productId: product.id, name: "تغليف هدية", priceIqd: 1500 },
  });
  await prisma.storeCollection.create({
    data: {
      storeId: a.id,
      title: "وصل حديثاً",
      showInMenu: true,
      items: { create: { productId: product.id, position: 0 } },
    },
  });
  await prisma.productBundle.create({
    data: {
      storeId: a.id,
      name: "باقة الصيف",
      priceIqd: 18000,
      items: { create: { variantId: variant.id, quantity: 2, position: 0 } },
    },
  });
  await prisma.customerAddress.create({
    data: {
      storeId: a.id,
      customerId: customer.id,
      recipientName: "مستلم آخر",
      fullAddress: "المنصور، شارع ١٤ رمضان",
      city: "بغداد",
      governorate: "Baghdad",
      phoneContactNormalized: customer.phoneNormalized,
    },
  });
  await prisma.customerGroup.create({
    data: {
      storeId: a.id,
      name: "زبائن الجملة",
      members: { create: { customerId: customer.id } },
    },
  });
  await prisma.wishlistItem.create({
    data: {
      storeId: a.id,
      customerId: customer.id,
      productId: product.id,
      variantId: variant.id,
    },
  });
  await prisma.orderNote.create({
    data: {
      storeId: a.id,
      orderId: order.id,
      authorKind: "merchant",
      authorId: a.id,
      body: "يتّصل قبل الوصول",
    },
  });
  await prisma.orderContactMark.create({
    data: {
      storeId: a.id,
      orderId: order.id,
      mark: "no_answer",
      actorKind: "merchant",
      actorId: a.id,
    },
  });
  await prisma.storeCourier.create({
    data: { storeId: a.id, name: "مندوب الكرخ", governorates: ["Baghdad"] },
  });
  await prisma.storeOpeningHour.create({
    data: {
      storeId: a.id,
      weekday: 6,
      opensAt: new Date("1970-01-01T09:00:00Z"),
      closesAt: new Date("1970-01-01T22:30:00Z"),
    },
  });
  await prisma.storeSavedReply.create({
    data: { storeId: a.id, title: "ترحيب", body: "أهلاً، كيف نساعدك؟" },
  });
  const banner = await upload(
    `/merchant/stores/${a.slug}/banners`,
    a.token,
    "image",
    TINY_PNG,
    "banner.png",
    "image/png"
  );
  assert.equal(banner.status, 201, JSON.stringify(banner.payload));

  // ---------- 1. the owner's ZIP ----------
  const zip = await download(a.slug, a.token);
  assert.equal(zip.status, 200, zip.bytes.toString().slice(0, 300));
  assert.equal(zip.type, "application/zip");
  assert.match(zip.disposition, /attachment; filename="codiq-.*\.zip"/);
  const dir = scratch;
  writeFileSync(path.join(dir, "copy.zip"), zip.bytes);
  execFileSync("unzip", ["-tq", "copy.zip"], { cwd: dir }); // every CRC checks out
  execFileSync("unzip", ["-q", "copy.zip", "-d", "out"], { cwd: dir });
  const out = path.join(dir, "out");
  assert.deepEqual(readdirSync(out).sort(), [
    "README.txt",
    "banners.csv",
    "brands.csv",
    "bundles.csv",
    "categories.csv",
    "category-images.csv",
    "collection_products.csv",
    "collections.csv",
    "coupons.csv",
    "couriers.csv",
    "customer_addresses.csv",
    "customer_groups.csv",
    "customers.csv",
    "delivery_rates.csv",
    "images",
    "images.csv",
    "inventory_movements.csv",
    "ledger.csv",
    "loyalty.csv",
    "opening_hours.csv",
    "option_lists.csv",
    "order_details.csv",
    "order_history.csv",
    "order_notes.csv",
    "order_ratings.csv",
    "orders.csv",
    "payment_methods.csv",
    "product_addons.csv",
    "product_details.csv",
    "products.csv",
    "reels.csv",
    "returns.csv",
    "reviews.csv",
    "roles.csv",
    "saved_replies.csv",
    "settings.json",
    "shipments.csv",
    "store.csv",
    "team.csv",
    "till_days.csv",
    "till_returns.csv",
    "variant_details.csv",
    "wishlist.csv",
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
  const about = read("README.txt").split("\r\nوليس في النسخة")[0];
  for (const name of readdirSync(out).filter((name) => /\.(csv|json)$/.test(name)))
    assert.ok(about.includes(name), `the read-me says what ${name} is`);

  // ---------- 7. the rest of the store ----------
  const sku = `${testId}-P`;
  assert.deepEqual(rows("delivery_rates.csv")[1], "Baghdad,3000,true,,");
  assert.deepEqual(rows("variant_details.csv")[1].split(",").slice(0, 5), [
    sku,
    variant.sku,
    "6500",
    "#cc2200",
    "حبتان في العلبة",
  ]);
  assert.ok(rows("product_details.csv")[1].startsWith(`${sku},دجلة,original,`));
  assert.deepEqual(rows("brands.csv").slice(1), ["دجلة"]);
  assert.deepEqual(rows("product_addons.csv")[1], `${sku},تغليف هدية,1500,true,0`);
  assert.deepEqual(rows("collections.csv")[1], "وصل حديثاً,true,true");
  assert.deepEqual(rows("collection_products.csv")[1], `وصل حديثاً,${sku}`);
  assert.deepEqual(rows("bundles.csv")[1], `باقة الصيف,,18000,true,${variant.sku},2`);
  assert.ok(rows("inventory_movements.csv").length > 1, "the sale's own movement");
  assert.ok(rows("customer_addresses.csv")[1].startsWith("'=HYPERLINK(1),"), "defused here too");
  assert.ok(read("customer_addresses.csv").includes("المنصور، شارع ١٤ رمضان"));
  assert.ok(rows("customer_groups.csv")[1].startsWith("زبائن الجملة,'=HYPERLINK(1),"));
  assert.ok(rows("wishlist.csv")[1].includes(`,${sku},${variant.sku},`));
  assert.ok(rows("order_details.csv")[1].startsWith(`${order.orderNumber},`));
  const moves = rows("order_history.csv").slice(1);
  assert.deepEqual(
    moves.slice(-4).map((row) => row.split(",")[3]),
    ["processing", "preparation", "out_for_delivery", "completed"]
  );
  assert.ok(read("order_notes.csv").includes("يتّصل قبل الوصول"));
  assert.match(read("order_notes.csv"), /,contact,merchant,no_answer/);
  assert.deepEqual(rows("couriers.csv")[1], "مندوب الكرخ,,Baghdad");
  assert.deepEqual(rows("opening_hours.csv")[1], "6,09:00,22:30");
  assert.deepEqual(rows("saved_replies.csv")[1], "ترحيب,أهلاً، كيف نساعدك؟");
  assert.ok(rows("store.csv").includes(`slug,${a.slug}`));
  assert.ok(rows("banners.csv")[1].startsWith("images/banner-1."));
  assert.ok(existsSync(path.join(out, rows("banners.csv")[1].split(",")[0])));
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
    [2, 1, ["storefront", "look", "orders", "delivery"]],
    "ق-321: the preview names the categories, the coupons and the settings that would change " +
      "(the invoice and loyalty sections already say what store B says)"
  );
  assert.equal(preview.payload.newCollections, 1, "ق-429: and the collections");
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
  assert.deepEqual([restored.payload.createdCategories, restored.payload.createdCoupons], [2, 1]);
  assert.equal(restored.payload.createdCollections, 1);
  const bCollection = await prisma.storeCollection.findFirstOrThrow({
    where: { storeId: b.id },
    include: { items: true },
  });
  assert.deepEqual(
    [bCollection.title, bCollection.showInMenu, bCollection.items.map((item) => item.productId)],
    ["وصل حديثاً", true, [copy.id]],
    "ق-429: the collection is back, with B's own copy of its product"
  );
  const bRate = await prisma.deliveryRate.findFirstOrThrow({ where: { storeId: b.id } });
  assert.deepEqual([bRate.amountIqd, bRate.isEnabled], [3000, true], "ق-429: the copy's price");
  assert.equal(bStore.freeDeliveryFromIqd, 40000, "ق-524: and its free delivery");
  const terms = [bStore.minOrderIqd, bStore.askSecondPhone, bStore.askOrderNote];
  assert.deepEqual(terms, [15000, false, true], "ق-526: and what it asks of an order");
  // Again: everything is already there, so nothing is added twice.
  const again = await restore(b.slug, b.token, zip.bytes, false);
  assert.equal(again.status, 201, JSON.stringify(again.payload));
  assert.deepEqual(
    [again.payload.createdProducts, again.payload.skippedProducts, again.payload.imagesAdded],
    [0, 1, 0]
  );
  assert.deepEqual(
    [
      again.payload.createdCategories,
      again.payload.createdCoupons,
      again.payload.createdCollections,
    ],
    [0, 0, 0],
    "ق-321: categories and coupons the store has are left as they are"
  );
  assert.equal((await inB())[0].images.length, 1);
  // Not a copy, not a ZIP, or a ZIP whose bytes were changed: refused, nothing written.
  // ق-509: a copy made when the colour and the font sat among the storefront's settings.
  const lookOnly = (storefront) =>
    JSON.stringify({ format: "codiq-store-settings", version: 1, storefront });
  const older = await restore(
    b.slug,
    b.token,
    await zipOf({
      "products.csv": execFileSync("unzip", ["-p", "copy.zip", "products.csv"], { cwd: dir }),
      "settings.json": lookOnly({ themeAccent: "#0f766e", themeFont: "tajawal" }),
    }),
    false
  );
  assert.equal(older.status, 201, JSON.stringify(older.payload));
  const worn = await prisma.store.findUniqueOrThrow({ where: { id: b.id } });
  assert.deepEqual([worn.themeAccent, worn.themeFont], ["#0f766e", "tajawal"]);

  const notCopy = await restore(b.slug, b.token, await zipOf({ "x.txt": "x" }));
  assert.equal(notCopy.payload?.error?.code, "RESTORE_NOT_A_COPY");
  // A copy whose product rows are broken: the whole restore is refused, rows named.
  const brokenRows = await restore(
    b.slug,
    b.token,
    await zipOf({
      "products.csv":
        "product_sku,product_name,variant_sku,price_iqd\r\n" +
        `${testId}-BAD,منتج,${testId}-BAD-1,not-a-price\r\n`,
    })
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

  // ---------- 11. a product comes back whole ----------
  await openCodes(prisma);
  const c = await storeOf("c", 7);
  const d = await storeOf("d", 8);
  await prisma.storeBrand.create({ data: { storeId: d.id, name: "Dijla" } });
  const others = Array.from({ length: 98 }, (_, n) => ({ storeId: d.id, name: `علامة ${n}` }));
  await prisma.storeBrand.createMany({ data: others });
  const cBrand = await prisma.storeBrand.create({ data: { storeId: c.id, name: "dijla" } });
  const cOther = await prisma.storeBrand.create({ data: { storeId: c.id, name: "الرافدين" } });
  const hour = 60 * 60 * 1000;
  const today = Math.floor(Date.now() / 1000) * 1000;
  const dayAfter = (days) => new Date(new Date(today).setUTCHours(0, 0, 0, 0) + days * 24 * hour);
  const of = (key, name, details) =>
    prisma.product.create({
      data: {
        storeId: c.id,
        sku: `${testId}-${key}`,
        name,
        priceIqd: 20000,
        stockQuantity: 5,
        ...details,
      },
    });
  const phoneCategory = await prisma.marketCategory.findFirstOrThrow({ orderBy: { id: "asc" } });
  await of("FULL", "عطر", {
    brandId: cBrand.id,
    tags: ["original", "free_delivery"],
    condition: "refurbished",
    compareAtPriceIqd: 30000,
    salePercent: 25,
    saleStartsAt: new Date(today - hour),
    saleEndsAt: new Date(today + 48 * hour),
    maxPerOrder: 3,
    specs: [{ name: "الحجم", value: "١٠٠ مل، زجاج" }],
    seoTitle: "عطر أصلي، ١٠٠ مل",
    attributes: [{ group: "النوتة", rows: [{ key: "مقدّمة", value: "ليمون" }] }],
    marketCategoryId: phoneCategory.id,
    landingEnabled: true,
  });
  await of("PRE", "هاتف قادم", {
    brandId: cOther.id,
    isPreorder: true,
    preorderReleaseOn: dayAfter(60),
    preorderShipsBy: dayAfter(69),
    preorderCap: 40,
  });
  await of("FILE", "كتاب رقمي", {
    digitalKind: "content",
    digitalContent: "=رابط: https://example.test/book\nالرمز 7",
  });
  await of("CODE", "بطاقة شحن", { digitalKind: "codes", tags: ["free_delivery"] });
  const stopped = await of("STOP", "موقوف", {});
  await prisma.product.update({ where: { id: stopped.id }, data: { isActive: false } });
  await of("PAST", "تخفيض انتهى", {
    salePercent: 10,
    saleStartsAt: new Date(today - 48 * hour),
    saleEndsAt: new Date(today - hour),
  });
  const full = await prisma.product.findFirstOrThrow({
    where: { storeId: c.id, name: "عطر" },
    include: { variants: true },
  });
  const large = await prisma.productVariant.create({
    data: {
      storeId: c.id,
      productId: full.id,
      sku: `${testId}-FULL-L`,
      name: "كبير",
      priceIqd: 35000,
      stockQuantity: 2,
      position: 1,
      swatch: "#00aa11",
      quantityNote: "2×50 مل",
    },
  });
  await prisma.variantCost.createMany({
    data: [
      { storeId: c.id, variantId: full.variants[0].id, costIqd: 12000 },
      { storeId: c.id, variantId: large.id, costIqd: 0 },
    ],
  });
  await prisma.productAddon.createMany({
    data: [
      { storeId: c.id, productId: full.id, name: "تغليف", priceIqd: 1000, sortOrder: 0 },
      {
        storeId: c.id,
        productId: full.id,
        name: "بطاقة",
        priceIqd: 0,
        isActive: false,
        sortOrder: 1,
      },
    ],
  });
  const card = await prisma.productVariant.findFirstOrThrow({
    where: { storeId: c.id, sku: `${testId}-CODE` },
  });
  const book = await prisma.productVariant.findFirstOrThrow({
    where: { storeId: c.id, sku: `${testId}-FILE` },
  });
  const bundleOf = (name, second) =>
    prisma.productBundle.create({
      data: {
        storeId: c.id,
        name,
        description: "وصف، بفاصلة",
        priceIqd: 40000,
        items: {
          create: [
            { variantId: large.id, quantity: 1, position: 0 },
            { variantId: second.id, quantity: 2, position: 1 },
          ],
        },
      },
    });
  await bundleOf("باقة العطر", book);
  await bundleOf("باقة الرموز", card);
  const whole = await download(c.slug, c.token);
  assert.equal(whole.status, 200, whole.bytes.toString().slice(0, 300));
  const promise = await restore(d.slug, d.token, whole.bytes, true);
  assert.equal(promise.status, 200, JSON.stringify(promise.payload));
  assert.equal(promise.payload.newProducts, 6);
  assert.deepEqual(promise.payload.codesProducts, ["بطاقة شحن"], "11: the preview names it");
  assert.deepEqual(promise.payload.detailsRefused, []);
  assert.equal(promise.payload.newBundles, 2);
  assert.equal(await prisma.product.count({ where: { storeId: d.id } }), 0);
  const back = await restore(d.slug, d.token, whole.bytes, false);
  assert.equal(back.status, 201, JSON.stringify(back.payload));
  assert.deepEqual([back.payload.createdProducts, back.payload.codesProducts.length], [6, 1]);
  const detailsIn = async (storeId) => {
    const products = await prisma.product.findMany({
      where: { storeId },
      include: {
        brand: true,
        variants: { include: { costs: true }, orderBy: { position: "asc" } },
        addons: { orderBy: { sortOrder: "asc" } },
      },
    });
    return Object.fromEntries(
      products.map((row) => [
        row.sku.slice(testId.length + 1),
        {
          brand: row.brand?.name.toLowerCase() ?? null,
          tags: row.tags,
          condition: row.condition,
          compareAt: row.compareAtPriceIqd,
          sale: [row.salePercent, row.saleStartsAt, row.saleEndsAt],
          maxPerOrder: row.maxPerOrder,
          specs: row.specs,
          seoTitle: row.seoTitle,
          attributes: row.attributes,
          marketCategoryId: row.marketCategoryId,
          landing: row.landingEnabled,
          preorder: [row.isPreorder, row.preorderReleaseOn, row.preorderShipsBy, row.preorderCap],
          digital: [row.digitalKind, row.digitalContent],
          isActive: row.isActive,
          stock: row.stockQuantity,
          options: row.variants.map((option) => [
            option.stockQuantity,
            option.isActive,
            option.costs[0]?.costIqd ?? null,
            option.swatch,
            option.quantityNote,
          ]),
          addons: row.addons.map((addon) => [addon.name, addon.priceIqd, addon.isActive]),
        },
      ])
    );
  };
  const expected = await detailsIn(c.id);
  expected.CODE = {
    ...expected.CODE,
    isActive: false,
    stock: 0,
    options: [[0, false, null, null, null]],
  };
  expected.PAST.sale = [null, null, null]; // a sale that ended does not come back
  assert.deepEqual(await detailsIn(d.id), expected, "11: every detail, as it was");
  assert.deepEqual(
    (await prisma.storeBrand.findMany({ where: { storeId: d.id } }))
      .map((row) => row.name)
      .filter((name) => !name.startsWith("علامة "))
      .sort(),
    ["Dijla", "الرافدين"],
    "11: its own brand where it has one of that name, and a new one where it has none"
  );
  assert.deepEqual(
    [back.payload.createdBundles, back.payload.bundlesFailed],
    [1, ["باقة الرموز"]],
    "11: a bundle needs every product of it on sale"
  );
  const [bundle] = await prisma.productBundle.findMany({
    where: { storeId: d.id },
    include: { items: { include: { variant: true }, orderBy: { position: "asc" } } },
  });
  assert.deepEqual(
    [bundle.name, bundle.description, bundle.priceIqd, bundle.isActive],
    ["باقة العطر", "وصف، بفاصلة", 40000, true]
  );
  assert.deepEqual(
    bundle.items.map((item) => [item.variant.sku, item.quantity, item.variant.storeId === d.id]),
    [
      [`${testId}-FULL-L`, 1, true],
      [`${testId}-FILE`, 2, true],
    ]
  );
  // A sheet edited by hand: what the product's screens refuse is named, and is not on sale.
  const twoOptions = (key) =>
    ["", "-2"]
      .map(
        (end) => `${testId}-${key},منتج ${key},${testId}-${key}${end},خيار${end},5000,4,true\r\n`
      )
      .join("");
  const byHand = await zipOf({
    "products.csv":
      "product_sku,product_name,variant_sku,variant_name,price_iqd,stock_quantity,is_active\r\n" +
      ["CHEAP", "TAG", "TWO", "AHEAD", "FINE"].map(twoOptions).join(""),
    "product_details.csv":
      "product_sku,tags,compare_at_price_iqd,digital_kind,brand,is_preorder\r\n" +
      `${testId}-CHEAP,,4000,,,\r\n${testId}-TAG,rubbish,,,,\r\n` +
      `${testId}-TWO,,,codes,,\r\n${testId}-AHEAD,,,,,true\r\n` +
      `${testId}-FINE,imported,6000,,علامة زائدة,\r\n${testId}-FULL,limited_edition,,,,\r\n`,
  });
  const partly = await restore(d.slug, d.token, byHand, false);
  assert.equal(partly.status, 201, JSON.stringify(partly.payload));
  assert.deepEqual(
    [partly.payload.createdProducts, partly.payload.detailsRefused, partly.payload.codesProducts],
    // ق-541: the last one is a pre-order without a cap.
    [5, ["منتج CHEAP", "منتج TAG", "منتج TWO", "منتج AHEAD"], []]
  );
  assert.deepEqual(partly.payload.brandsLeftOut, ["علامة زائدة"], "11: a store keeps a hundred");
  const now = await detailsIn(d.id);
  for (const key of ["CHEAP", "TAG", "TWO", "AHEAD"])
    assert.deepEqual([now[key].isActive, now[key].digital], [false, [null, null]], key);
  assert.deepEqual(
    [now.FINE.isActive, now.FINE.tags, now.FINE.compareAt],
    [true, ["imported"], 6000]
  );
  assert.deepEqual(now.FULL, expected.FULL, "11: a product the store has is left as it is");
  await closeCodes(prisma);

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

  // ---------- 9. what the copy could not take is named ----------
  const [kept] = await prisma.productImage.findMany({ where: { productId: product.id } });
  const like = { storeId: a.id, productId: product.id, contentType: "image/webp" };
  await prisma.productImage.createMany({
    data: [
      { ...like, objectKey: `${kept.objectKey}-gone`, byteSize: 10, sortOrder: 5 },
      { ...like, objectKey: `${kept.objectKey}-large`, byteSize: 5 * 1024 * 1024, sortOrder: 6 },
    ],
  });
  await bucket.s3.send(
    new CopyObjectCommand({
      Bucket: bucket.bucket,
      Key: `${kept.objectKey}-large`,
      CopySource: `${bucket.bucket}/${kept.objectKey}`,
    })
  );
  const second = await download(a.slug, a.token);
  assert.equal(second.status, 200, second.bytes.toString().slice(0, 300));
  writeFileSync(path.join(dir, "second.zip"), second.bytes);
  const inSecond = (name) =>
    execFileSync("unzip", ["-p", "second.zip", name], { cwd: dir }).toString("utf8");
  assert.ok(inSecond("README.txt").includes("صور لم تدخل النسخة (1):"));
  assert.ok(inSecond("README.txt").includes(`- المنتج ${sku}، الصورة 2: لم تُوجد في التخزين`));
  assert.equal(inSecond("images.csv").trim().split("\r\n").length, 3, "the two that are there");
  const put = [];
  const { leftOut } = await exportImages(
    a.id,
    { add: async (name) => void put.push(name) },
    1024 * 1024 // less than the row says, though the picture itself is a few bytes
  );
  assert.deepEqual(leftOut, [
    { what: `المنتج ${sku}، الصورة 2`, why: "missing" },
    { what: `المنتج ${sku}، الصورة 3`, why: "size" },
  ]);
  assert.ok(put.includes("images/1.webp") && !put.includes("images/2.webp"), put.join());
  assert.ok(!read("README.txt").includes("صور لم تدخل"), "a whole copy has no such list");

  // ---------- 10. two a day, and a failed one is given back ----------
  const again2 = await download(a.slug, a.token, { fresh: false });
  assert.equal(again2.status, 200, "10: the day's second copy");
  const third = await download(a.slug, a.token, { fresh: false });
  assert.equal(third.status, 429, "10: not a third");
  assert.match(third.bytes.toString(), /نسختين كاملتين/);
  bucket.stop();
  assert.ok((await download(a.slug, a.token)).status >= 500, "10: no bucket, no copy");
  await prisma.productImage.deleteMany({ where: { storeId: a.id } });
  await prisma.storeBanner.deleteMany({ where: { storeId: a.id } });
  for (const expected of [200, 200, 429])
    assert.equal((await download(a.slug, a.token, { fresh: false })).status, expected, "10");

  // ---------- 8. nothing left on the disk ----------
  assert.deepEqual(onDisk(), [], "every copy's file is gone");

  console.log("store-export: ok");
} finally {
  server.close();
  await prisma.$disconnect();
  bucket.stop();
}
