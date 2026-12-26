/**
 * The till beside the sale itself, over HTTP and against the database:
 *
 *   ق-520  a scanned code is answered by its product, an option's own code too, in this store alone.
 *   ق-521  the number the till printed is the sale's number; one already used gets a tail, never a
 *          second sale of the same number. The receipt's settings are the merchant's to change.
 *
 * Run: pnpm till:test
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { jsonRequest } from "./helpers/json-request.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { testDatabase } from "./helpers/web-server.mjs";

process.env.SESSION_JWT_SECRET ??= "till-integration-secret-not-for-production";
const { prisma } = await testDatabase();
const { createApp } = await import("../src/http/app.ts");
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const request = jsonRequest(`http://127.0.0.1:${server.address().port}`, {
  clear: () => prisma.$executeRaw`DELETE FROM storefront_rate_limits`,
  origin: "writes",
  body: "truthy",
});
const runId = `till-${Date.now().toString(36)}`;

/** A merchant with a store, signed in. */
async function shop(tag) {
  const email = `${runId}.${tag}@codiq.test`;
  const password = "TillMerchant2026!";
  const phone = `+9647${String(Date.now() + tag.charCodeAt(0)).slice(-9)}`;
  const who = { ownerName: "صاحب المتجر", businessName: `متجر ${tag}`, phone, email, password };
  const made = await registerMerchantDirect(who);
  assert.equal(made.status, 201, JSON.stringify(made.payload));
  const slug = `${runId}-${tag}`;
  const store = await prisma.store.create({
    data: { merchantId: made.payload.account.id, name: slug, slug, defaultSubdomain: slug },
  });
  const body = { identifier: email, password };
  const login = await request("/auth/merchant/login", { method: "POST", body });
  const token = login.payload.accessToken;
  const call = (method, path, sent) =>
    request(`/merchant/stores/${slug}/pos${path}`, { method, token, body: sent });
  return { store, token, slug, get: (path) => call("GET", path), call };
}

/** A product whose one option has `stock` pieces. */
async function goods(storeId, sku, priceIqd, stock, more = {}) {
  const data = { storeId, sku, name: `منتج ${sku}`, priceIqd, isActive: true, ...more };
  const product = await prisma.product.create({ data });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });
  await prisma.productVariant.update({
    where: { id: variant.id },
    data: { stockQuantity: stock },
  });
  return { product, variant };
}

try {
  const a = await shop("a");
  const b = await shop("b");

  // ── ق-520: a scanned code ─────────────────────────────────────────────────
  const shirt = await goods(a.store.id, "6281000000017", 10_000, 10);
  const large = await prisma.productVariant.create({
    data: {
      ...{ storeId: a.store.id, productId: shirt.product.id, sku: "SHIRT-L", name: "كبير" },
      ...{ priceIqd: 15_000, stockQuantity: 4, isDefault: false, position: 1 },
    },
  });
  await goods(b.store.id, "6289999999999", 9_000, 1);
  const scan = async (code) => {
    const reply = await a.get(`/scan?code=${encodeURIComponent(code)}`);
    assert.equal(reply.status, 200, JSON.stringify(reply.payload));
    return reply.payload.products.flatMap((product) => product.variants.map(({ id }) => id));
  };
  assert.deepEqual(await scan("6281000000017"), [shirt.variant.id]);
  assert.deepEqual(await scan("٦٢٨١٠٠٠٠٠٠٠١٧"), [shirt.variant.id], "in Arabic digits too");
  assert.deepEqual(await scan("shirt-l"), [large.id], "an option's own code finds that option");
  assert.deepEqual(await scan("628100000001"), [], "part of a code is not a code");
  assert.deepEqual(await scan("6289999999999"), [], "another store's product is not here");
  const binned = await request(
    `/merchant/stores/${a.slug}/catalog/products/${shirt.product.id}/variants/${large.id}`,
    {
      method: "DELETE",
      token: a.token,
    }
  );
  assert.ok(binned.status < 300, JSON.stringify(binned.payload));
  assert.deepEqual(await scan("SHIRT-L"), [], "one in the bin is not sold");
  const foreign = await request(`/merchant/stores/${a.slug}/pos/scan?code=1`, { token: b.token });
  assert.ok([403, 404].includes(foreign.status), `another merchant: ${foreign.status}`);

  // ── ق-521: the receipt's number, and its settings ─────────────────────────
  const paired = await a.call("POST", "/devices", { label: "كاشير ١" });
  const { id: deviceId, deviceShort } = paired.payload.device;
  const sell = async (receiptNumber, lines = [[shirt.variant, 1]], more = {}) => {
    const sold = lines.map(([variant, quantity]) => {
      return { variantId: variant.id, quantity, unitPriceIqd: variant.priceIqd };
    });
    const sum = sold.reduce((all, line) => all + line.quantity * line.unitPriceIqd, 0);
    const discountIqd = more.discountIqd ?? 0;
    const body = {
      ...{ deviceId, ticketId: randomUUID(), lines: sold, discountIqd, receiptNumber },
      ...{ totalIqd: sum - discountIqd, deviceReportedAt: new Date().toISOString() },
      ...more,
    };
    const reply = await a.call("POST", "/tickets", body);
    assert.ok([200, 201].includes(reply.status), JSON.stringify(reply.payload));
    return { body, order: reply.payload.order };
  };
  const setup = async () => (await a.get("/setup")).payload;
  assert.equal((await setup()).lastNumbers[deviceId], undefined, "a new device has no number yet");
  const first = await sell(1001);
  assert.equal(first.order.orderNumber, `POS-${deviceShort}-1001`);
  assert.equal((await setup()).lastNumbers[deviceId], 1001);
  const again = await a.call("POST", "/tickets", { ...first.body, receiptNumber: 1005 });
  assert.equal(again.status, 200, "the same sale sent again, under any number, is that sale");
  assert.equal(again.payload.order.orderNumber, `POS-${deviceShort}-1001`);
  const taken = await sell(1001);
  assert.match(taken.order.orderNumber, /^POS-[^-]+-1001-[A-Z0-9]{3}$/);
  const older = await sell(undefined);
  assert.match(older.order.orderNumber, /^POS-[^-]+-[A-Z0-9]{6,}$/);

  await prisma.store.update({
    where: { id: a.store.id },
    data: { addressLine: "الكرادة", city: "بغداد", supportPhone: "+9647705550142" },
  });
  const opened = await setup();
  assert.deepEqual(opened.receipt, { paper: "80", logo: true, auto: false, foot: "" });
  assert.deepEqual(opened.shop, {
    ...{ name: a.slug, address: "الكرادة، بغداد", phone: "+9647705550142", logoUrl: null },
  });
  assert.equal(opened.cashier, "صاحب المتجر");
  const wanted = { paper: "58", logo: false, auto: true, foot: "الإرجاع خلال ٧ أيام" };
  const saved = await a.call("PUT", "/receipt", wanted);
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  assert.deepEqual((await setup()).receipt, wanted);
  for (const wrong of [
    { ...wanted, paper: "70" },
    { ...wanted, foot: "ا".repeat(61) },
  ])
    assert.equal((await a.call("PUT", "/receipt", wrong)).status, 422);

  console.log(JSON.stringify({ suite: "till", status: "passed" }));
} finally {
  await prisma.$disconnect();
  server.close();
}
