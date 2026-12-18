/**
 * Ideas study ع-9 — a variant's quantity note («5×5 مل», «علبة 12 قطعة»):
 *
 *   a variant made without one reads `quantityNote: null`; the merchant writes it on create or
 *   on edit (trimmed, up to 40 characters), and clears it with null or an empty string; a
 *   longer value or a non-string is refused (422) and changes nothing; the public product page
 *   carries each variant's note; duplicating the product copies it; another store cannot set
 *   this store's note.
 *
 * Run: pnpm variant-quantity-note:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `qnote-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "variant-quantity-note-test-secret-only-not-for-production"
);
const phone = (n) => `+9647${n}${String(Date.now()).slice(-8)}`;

try {
  const a = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: phone(5),
    password: "VariantNoteA!2026",
  });
  const b = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: phone(6),
    password: "VariantNoteB!2026",
  });
  const product = await prisma.product.create({
    data: { storeId: a.id, sku: `${testId}-p`, name: "عطر", priceIqd: 10000, isActive: true },
  });
  const base = (who) => `/merchant/stores/${who.slug}/catalog/products/${product.id}/variants`;
  const make = (body) =>
    request(base(a), { method: "POST", token: a.token, body: { priceIqd: 10000, ...body } });

  const plain = await make({ sku: `${testId}-plain`, name: "عبوة كاملة" });
  assert.equal(plain.status, 201, JSON.stringify(plain.payload));
  assert.equal(plain.payload.variant.quantityNote, null, "no note until the merchant writes one");

  const samples = await make({ sku: `${testId}-s`, name: "عيّنات", quantityNote: "  5×5 مل " });
  assert.equal(samples.status, 201, JSON.stringify(samples.payload));
  assert.equal(samples.payload.variant.quantityNote, "5×5 مل", "stored trimmed");

  const patch = (who, id, body) =>
    request(`${base(who)}/${id}`, { method: "PATCH", token: who.token, body });
  const plainId = plain.payload.variant.id;
  const given = await patch(a, plainId, { quantityNote: "100 مل" });
  assert.equal(given.status, 200, JSON.stringify(given.payload));
  assert.equal(given.payload.variant.quantityNote, "100 مل");

  for (const bad of ["x".repeat(41), 12, { a: 1 }]) {
    const refused = await patch(a, plainId, { quantityNote: bad });
    assert.equal(refused.status, 422, `refused: ${JSON.stringify(bad)}`);
  }
  const badCreate = await make({ sku: `${testId}-bad`, name: "سيئ", quantityNote: "y".repeat(41) });
  assert.equal(badCreate.status, 422, "a long note refuses the whole create");
  const stored = await prisma.productVariant.findUnique({ where: { id: plainId } });
  assert.equal(stored.quantityNote, "100 مل", "a refused value changes nothing");

  const page = await request(`/store/${a.slug}/products/${product.id}`);
  assert.equal(page.status, 200, JSON.stringify(page.payload));
  const notes = Object.fromEntries(
    page.payload.product.variants.map((v) => [v.sku, v.quantityNote])
  );
  assert.equal(notes[`${testId}-s`], "5×5 مل", "the public page carries the note");
  assert.equal(notes[`${testId}-plain`], "100 مل");

  const copy = await request(
    `/merchant/stores/${a.slug}/catalog/products/${product.id}/duplicate`,
    { method: "POST", token: a.token }
  );
  assert.equal(copy.status, 201, JSON.stringify(copy.payload));
  const copied = await prisma.productVariant.findMany({
    where: { productId: copy.payload.product.id, quantityNote: { not: null } },
  });
  assert.deepEqual(copied.map((v) => v.quantityNote).sort(), ["100 مل", "5×5 مل"].sort());

  const cleared = await patch(a, plainId, { quantityNote: null });
  assert.equal(cleared.status, 200, JSON.stringify(cleared.payload));
  assert.equal(cleared.payload.variant.quantityNote, null, "null clears it");
  const emptied = await patch(a, samples.payload.variant.id, { quantityNote: "   " });
  assert.equal(emptied.status, 200, JSON.stringify(emptied.payload));
  assert.equal(emptied.payload.variant.quantityNote, null, "an empty note clears it");

  const foreign = await patch(b, plainId, { quantityNote: "سرقة" });
  assert.equal(foreign.status, 404, "another store cannot reach this store's variant");

  console.log("ع-9 variant quantity note: all checks passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
