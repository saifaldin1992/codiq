/**
 * ق-478 — a product after it is saved: its pictures, its code, its price, and its removal.
 *
 *   1. A product or an option without a code gets the store's next one; a code the merchant
 *      wrote stays as written, and the same form sent twice is one product.
 *   2. A price is written: an empty box, blanks and `null` are refused by name and save nothing.
 *   3. A price that reaches «السعر قبل الخصم» is refused with what to do, from every door.
 *   4. On a published product a picture is removed, another added and all put in order; the shop
 *      shows the new order, the bucket keeps no removed picture, and eight is the most.
 *   5. A product leaves with an idle cart still holding it; a cart in use holds it back.
 *
 * Run: pnpm product-form:test
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { startMotoBucket, TINY_PNG } from "./helpers/moto-bucket.mjs";

const testId = `form-${Date.now().toString(36)}`;
const bucket = await startMotoBucket(4617, `codiq-${testId}`);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "product-form-test-secret-only-not-for-production"
);
const { signUp } = firstDayStores({ prisma, base, request, testId });

/** The catalog as the merchant's own form reaches it. */
const catalogOf = (store) => {
  const root = `/merchant/stores/${store.slug}/catalog/products`;
  const send = (method, path, body) =>
    request(`${root}${path}`, { method, token: store.token, body });
  const upload = async (productId, count) => {
    const form = new FormData();
    for (let index = 0; index < count; index += 1)
      form.append("images", new Blob([TINY_PNG], { type: "image/png" }), `p${index}.png`);
    const answer = await fetch(`${base}${root}/${productId}/images`, {
      method: "POST",
      headers: { origin: base, authorization: `Bearer ${store.token}` },
      body: form,
    });
    return { status: answer.status, payload: await answer.json() };
  };
  return { send, upload };
};
const LAMP = { name: "مصباح", priceIqd: 20000, stockQuantity: 5, isActive: true };
const refused = (answer, status, code) => {
  assert.equal(answer.status, status, JSON.stringify(answer.payload));
  assert.equal(answer.payload.error.code, code, JSON.stringify(answer.payload));
  return answer.payload.error.message;
};
const ids = (images) => images.map((image) => image.id);

try {
  const a = await signUp("a", 1);
  const b = await signUp("b", 2);
  const shop = catalogOf(a);
  const add = async (more) => {
    const answer = await shop.send("POST", "", { ...LAMP, ...more });
    assert.equal(answer.status, 201, JSON.stringify(answer.payload));
    return answer.payload.product;
  };

  // ── 1. the code writes itself ────────────────────────────────────────────
  const first = await add({});
  assert.equal(first.sku, "P-1001");
  assert.equal((await add({ sku: "" })).sku, "P-1002", "an empty box is no code");
  assert.equal((await add({ sku: "LAMP-9" })).sku, "LAMP-9", "a written code stays");
  assert.equal((await catalogOf(b).send("POST", "", LAMP)).payload.product.sku, "P-1001");
  const together = await Promise.all([add({}), add({}), add({})]);
  assert.deepEqual(together.map((product) => product.sku).sort(), ["P-1003", "P-1004", "P-1005"]);
  const option = await shop.send("POST", `/${first.id}/variants`, { name: "كبير", priceIqd: 1 });
  assert.equal(option.status, 201, JSON.stringify(option.payload));
  assert.equal(option.payload.variant.sku, "P-1001-2");

  const idempotencyKey = randomUUID();
  const once = await add({ idempotencyKey, name: "شمعة" });
  const twice = await add({ idempotencyKey, name: "شمعة" });
  assert.equal(twice.id, once.id, "one form, one product");
  assert.equal(await prisma.product.count({ where: { storeId: a.id, name: "شمعة" } }), 1);

  // ── 2. no price, no product ──────────────────────────────────────────────
  const before = await prisma.product.count({ where: { storeId: a.id } });
  for (const priceIqd of ["", "   ", null, undefined, true]) {
    const label = `price ${JSON.stringify(priceIqd)}`;
    const said = refused(
      await shop.send("POST", "", { ...LAMP, priceIqd }),
      422,
      "VALIDATION_FAILED"
    );
    assert.ok(said.startsWith("السعر:"), `${label}: ${said}`);
    if (priceIqd === undefined) continue;
    refused(await shop.send("PATCH", `/${first.id}`, { priceIqd }), 422, "VALIDATION_FAILED");
    const draft = { name: "صغير", priceIqd };
    refused(await shop.send("POST", `/${first.id}/variants`, draft), 422, "VALIDATION_FAILED");
  }
  assert.equal(await prisma.product.count({ where: { storeId: a.id } }), before);
  const kept = await prisma.product.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(kept.priceIqd, 20000);
  assert.equal((await add({ priceIqd: "7500" })).priceIqd, 7500, "a price typed in a box");

  // ── 3. under «السعر قبل الخصم» ───────────────────────────────────────────
  await prisma.product.update({ where: { id: first.id }, data: { compareAtPriceIqd: 25000 } });
  const main = first.variants.find((variant) => variant.isDefault);
  for (const path of [`/${first.id}`, `/${first.id}/variants/${main.id}`]) {
    const said = refused(
      await shop.send("PATCH", path, { priceIqd: 25000 }),
      422,
      "PRICE_ABOVE_COMPARE_AT"
    );
    assert.ok(said.includes("«السعر قبل الخصم»"), said);
    assert.equal((await shop.send("PATCH", path, { priceIqd: 24000 })).status, 200);
  }

  // ── 4. the pictures of a published product ───────────────────────────────
  const uploaded = await shop.upload(first.id, 3);
  assert.equal(uploaded.status, 201, JSON.stringify(uploaded.payload));
  const [one, two, three] = ids(uploaded.payload.images);
  const removed = await shop.send("DELETE", `/${first.id}/images/${one}`);
  assert.equal(removed.status, 200, JSON.stringify(removed.payload));
  assert.deepEqual(ids(removed.payload.images), [two, three]);
  const [four] = ids((await shop.upload(first.id, 1)).payload.images);
  const order = [four, three, two];
  const ordered = await shop.send("PUT", `/${first.id}/images/order`, { imageIds: order });
  assert.equal(ordered.status, 200, JSON.stringify(ordered.payload));
  assert.deepEqual(ids(ordered.payload.images), order);
  const shown = await request(`/store/${a.slug}/products/${first.id}`);
  assert.deepEqual(ids(shown.payload.product.images), order, "the shop shows the new order");

  const stored = await bucket.s3.send(new ListObjectsV2Command({ Bucket: bucket.bucket }));
  assert.equal(stored.KeyCount, 3 * 3, "three sizes of three pictures, and no removed one");
  for (const imageIds of [
    [four, three],
    [four, three, one],
    [four, four, three],
  ])
    refused(
      await shop.send("PUT", `/${first.id}/images/order`, { imageIds }),
      409,
      "PRODUCT_IMAGES_CHANGED"
    );
  refused(await shop.send("DELETE", `/${first.id}/images/${one}`), 404, "RESOURCE_NOT_FOUND");
  const theirs = catalogOf({ slug: b.slug, token: b.token });
  refused(await theirs.send("DELETE", `/${first.id}/images/${two}`), 404, "RESOURCE_NOT_FOUND");
  refused(await shop.upload(first.id, 6), 422, "PRODUCT_IMAGES_FULL");
  assert.equal((await shop.upload(first.id, 5)).status, 201);
  assert.equal(await prisma.productImage.count({ where: { productId: first.id } }), 8);

  // ── 5. leaving while a cart holds it ─────────────────────────────────────
  const put = async (body) => {
    await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
    const answer = await cookieBrowser(base).request(`/store/${a.slug}/cart/items`, {
      method: "POST",
      body: { quantity: 1, ...body },
    });
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload.cart;
  };
  const leave = (cart, hours) =>
    prisma.shoppingCart.update({
      where: { id: cart.id },
      data: { lastActivityAt: new Date(Date.now() - hours * 60 * 60 * 1000) },
    });
  const big = option.payload.variant;
  const cart = await put({ productId: first.id });
  const optionCart = await put({ productId: first.id, variantId: big.id });
  refused(await shop.send("DELETE", `/${first.id}/variants/${big.id}`), 409, "VARIANT_IN_USE");
  await leave(optionCart, 25);
  const gone = await shop.send("DELETE", `/${first.id}/variants/${big.id}`);
  assert.ok(gone.status < 300, JSON.stringify(gone.payload));
  refused(await shop.send("DELETE", `/${first.id}`), 409, "PRODUCT_IN_ACTIVE_CART");
  await leave(cart, 25);
  const deleted = await shop.send("DELETE", `/${first.id}`);
  assert.ok(deleted.status < 300, JSON.stringify(deleted.payload));
  const after = await prisma.shoppingCart.findUniqueOrThrow({
    where: { id: cart.id },
    include: { items: true },
  });
  assert.equal(after.items.length, 0);
  assert.ok(after.version > cart.version, "a page open on that cart is told it changed");

  console.log("product-form: pictures, code, price and removal — passed");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
  bucket.stop();
}
