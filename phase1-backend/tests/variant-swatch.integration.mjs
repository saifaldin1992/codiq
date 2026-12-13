/**
 * Ideas study ك-2 — a variant's colour swatch:
 *
 *   a variant made without a swatch reads `swatch: null`; the merchant gives it a colour
 *   (#rrggbb, stored lower-case) on create or on edit, and clears it with null; a value that
 *   is not a six-digit hex colour is refused (422) and changes nothing; the public product
 *   page carries each variant's swatch so the picker can draw it; another store cannot set
 *   this store's swatch.
 *
 * Run: pnpm variant-swatch:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `swatch-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "variant-swatch-test-secret-only-not-for-production"
);
const phone = (n) => `+9647${n}${String(Date.now()).slice(-8)}`;

try {
  const a = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: phone(5),
    password: "VariantSwatchA!2026",
  });
  const b = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: phone(6),
    password: "VariantSwatchB!2026",
  });
  const product = await prisma.product.create({
    data: { storeId: a.id, sku: `${testId}-p`, name: "قميص", priceIqd: 10000, isActive: true },
  });
  const base = (who) => `/merchant/stores/${who.slug}/catalog/products/${product.id}/variants`;
  const make = (body) =>
    request(base(a), { method: "POST", token: a.token, body: { priceIqd: 10000, ...body } });

  const plain = await make({ sku: `${testId}-plain`, name: "أبيض" });
  assert.equal(plain.status, 201, JSON.stringify(plain.payload));
  assert.equal(plain.payload.variant.swatch, null, "no swatch until the merchant gives one");

  const red = await make({ sku: `${testId}-red`, name: "أحمر", swatch: "#C0392B" });
  assert.equal(red.status, 201, JSON.stringify(red.payload));
  assert.equal(red.payload.variant.swatch, "#c0392b", "stored lower-case");

  const patch = (who, id, body) =>
    request(`${base(who)}/${id}`, { method: "PATCH", token: who.token, body });
  const plainId = plain.payload.variant.id;
  const given = await patch(a, plainId, { swatch: "#ffffff" });
  assert.equal(given.status, 200, JSON.stringify(given.payload));
  assert.equal(given.payload.variant.swatch, "#ffffff");

  for (const bad of ["red", "#fff", "#gggggg", "ffffff", 12]) {
    const refused = await patch(a, plainId, { swatch: bad });
    assert.equal(refused.status, 422, `refused: ${JSON.stringify(bad)}`);
  }
  const badCreate = await make({ sku: `${testId}-bad`, name: "سيئ", swatch: "blue" });
  assert.equal(badCreate.status, 422, "a bad swatch refuses the whole create");
  const stored = await prisma.productVariant.findUnique({ where: { id: plainId } });
  assert.equal(stored.swatch, "#ffffff", "a refused value changes nothing");

  const page = await request(`/store/${a.slug}/products/${product.id}`);
  assert.equal(page.status, 200, JSON.stringify(page.payload));
  const swatches = Object.fromEntries(page.payload.product.variants.map((v) => [v.sku, v.swatch]));
  assert.equal(swatches[`${testId}-red`], "#c0392b", "the public page carries the swatch");
  assert.equal(swatches[`${testId}-plain`], "#ffffff");

  const cleared = await patch(a, plainId, { swatch: null });
  assert.equal(cleared.status, 200, JSON.stringify(cleared.payload));
  assert.equal(cleared.payload.variant.swatch, null, "null clears it");

  const foreign = await patch(b, red.payload.variant.id, { swatch: "#000000" });
  assert.equal(foreign.status, 404, "another store cannot reach this store's variant");
  const kept = await prisma.productVariant.findUnique({ where: { id: red.payload.variant.id } });
  assert.equal(kept.swatch, "#c0392b");

  console.log("ك-2 variant swatch: all checks passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
