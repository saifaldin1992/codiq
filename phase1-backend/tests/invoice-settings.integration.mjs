/**
 * Ideas study ج-8 — the invoice customizer:
 *
 *   a store that never opened it reads the old invoice's defaults (the customer's note only),
 *   and its print sheet carries them; the choices save whole and come back as saved; a bad
 *   value or an unknown key is refused (422) and changes nothing; the print sheet then carries
 *   the store's own choices, and each line's first product picture only when pictures are on;
 *   another store reads its own defaults and cannot change this one's.
 *
 * Run: pnpm invoice-settings:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore, storeOrderMaker } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `invoice-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "invoice-settings-test-secret-only-not-for-production"
);
const phone = (n) => `+9647${n}${String(Date.now()).slice(-8)}`;

try {
  const a = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: phone(5),
    password: "InvoiceSettingsA!2026",
  });
  const b = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: phone(6),
    password: "InvoiceSettingsB!2026",
  });
  const path = (who) => `/merchant/stores/${who.slug}/settings/invoice`;
  const read = async (who) => {
    const answer = await request(path(who), { token: who.token });
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload.invoice;
  };
  const noText = { headerNote: "", footerNote: "", supportPhone: "" };
  const onlyNote = { showIssueDate: false, showSku: false, showImages: false, showQr: false };
  const defaults = { ...noText, ...onlyNote, showNote: true };
  assert.deepEqual(await read(a), defaults, "never opened: the invoice as it printed before");

  const product = await prisma.product.create({
    data: { storeId: a.id, sku: `${testId}-sku`, name: "قميص", priceIqd: 10000 },
  });
  const image = await prisma.productImage.create({
    data: {
      storeId: a.id,
      productId: product.id,
      objectKey: `${testId}/shirt.webp`,
      contentType: "image/webp",
      byteSize: 100,
    },
  });
  const order = await storeOrderMaker(prisma, a.id, testId)({ status: "new" });
  await prisma.orderItem.create({
    data: {
      orderId: order.id,
      productId: product.id,
      productName: "قميص",
      sku: `${testId}-sku`,
      quantity: 1,
      unitPriceIqd: 5000,
      lineTotalIqd: 5000,
    },
  });
  const sheet = async () => {
    const answer = await request(`/merchant/stores/${a.slug}/orders/print/sheet?ids=${order.id}`, {
      token: a.token,
    });
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload;
  };
  const before = await sheet();
  assert.deepEqual(before.invoice, defaults);
  assert.equal(before.orders[0].items[0].imageId, null, "pictures off: none read");

  const chosen = {
    headerNote: "  شكراً لتسوّقك معنا  ",
    footerNote: "الاستبدال خلال ٣ أيام",
    supportPhone: "07701234567",
    showIssueDate: true,
    showSku: true,
    showImages: true,
    showNote: false,
    showQr: true,
  };
  const saved = await request(path(a), { method: "PUT", token: a.token, body: chosen });
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  const expected = { ...chosen, headerNote: "شكراً لتسوّقك معنا" };
  assert.deepEqual(saved.payload.invoice, expected, "text is trimmed");
  assert.deepEqual(await read(a), expected);

  for (const bad of [
    { ...chosen, footerNote: "x".repeat(301) },
    { ...chosen, showQr: "yes" },
    { ...chosen, colour: "red" },
    { headerNote: "ناقص" },
  ]) {
    const refused = await request(path(a), { method: "PUT", token: a.token, body: bad });
    assert.equal(refused.status, 422, JSON.stringify(bad));
  }
  assert.deepEqual(await read(a), expected, "a refused save changes nothing");

  const after = await sheet();
  assert.deepEqual(after.invoice, expected, "the print sheet carries the store's choices");
  assert.equal(after.orders[0].items[0].imageId, image.id, "pictures on: the first one");

  assert.deepEqual(await read(b), defaults, "another store keeps its own defaults");
  const foreign = await request(path(a), { method: "PUT", token: b.token, body: chosen });
  assert.ok([403, 404].includes(foreign.status), `another merchant: ${foreign.status}`);

  console.log(JSON.stringify({ suite: "invoice-settings", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
