/**
 * Ideas study ج-8 / B-21 — the customer downloads the invoice of their own order, from their
 * account in the store:
 *
 *   the invoice is the merchant's own (the same store header and the customizer's choices), for
 *   the order's owner only — another customer, another store and nobody signed in are refused
 *   exactly like a missing order; it carries only what an invoice needs (no picking list, batch
 *   totals, courier or waybill); and a cancelled or rejected order has no invoice (409).
 *
 * Run: pnpm customer-invoice:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `cinv-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "customer-invoice-test-secret-only-not-for-production"
);
const stamp = String(Date.now()).slice(-7);
const codeOf = (answer) => answer.payload?.error?.code ?? answer.payload?.code;

try {
  const a = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${stamp}1`,
    password: "CustomerInvoiceA!2026",
  });
  const b = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: `+96477${stamp}2`,
    password: "CustomerInvoiceB!2026",
  });
  const choices = await request(`/merchant/stores/${a.slug}/settings/invoice`, {
    method: "PUT",
    token: a.token,
    body: {
      headerNote: "شكراً لتسوّقك",
      footerNote: "",
      supportPhone: "",
      showIssueDate: false,
      showSku: true,
      showImages: false,
      showNote: true,
      showQr: false,
    },
  });
  assert.equal(choices.status, 200, JSON.stringify(choices.payload));

  const register = async (slug, n) => {
    await prisma.storefrontRateLimit.deleteMany({});
    const answer = await request(`/store/${slug}/account/register`, {
      method: "POST",
      body: { phone: `+96478${stamp}${n}`, password: "InvoiceShopper!2026", fullName: `زبون ${n}` },
    });
    assert.equal(answer.status, 201, JSON.stringify(answer.payload));
    return { token: answer.payload.accessToken, id: answer.payload.account.id };
  };
  const [owner, other] = [await register(a.slug, 1), await register(a.slug, 2)];
  const elsewhere = await register(b.slug, 3);

  const order = (status, n) =>
    prisma.storeOrder.create({
      data: {
        storeId: a.id,
        customerId: owner.id,
        orderNumber: `INV-${stamp}-${n}`,
        status,
        customerName: "زبون 1",
        recipientPhone: `+96478${stamp}1`,
        shippingGovernorate: "Baghdad",
        shippingAddressLine1: "شارع الفاتورة 1",
        subtotalIqd: 20_000,
        deliveryFeeIqd: 3_000,
        totalIqd: 23_000,
        courierName: "مندوب داخلي",
        trackingNumber: "WB-1",
        items: {
          create: [
            {
              productName: "قميص",
              variantName: "أزرق",
              sku: "SH-1",
              quantity: 2,
              unitPriceIqd: 10_000,
              lineTotalIqd: 20_000,
            },
          ],
        },
      },
    });
  const delivered = await order("completed", 1);
  const cancelled = await order("cancelled", 2);

  const invoiceOf = (slug, orderId, token) =>
    request(`/store/${slug}/account/orders/${orderId}/invoice`, token ? { token } : {});

  const mine = await invoiceOf(a.slug, delivered.id, owner.token);
  assert.equal(mine.status, 200, JSON.stringify(mine.payload));
  assert.deepEqual(Object.keys(mine.payload).sort(), ["invoice", "order", "store", "storeSlug"]);
  assert.equal(mine.payload.store.slug, a.slug);
  assert.equal(mine.payload.invoice.headerNote, "شكراً لتسوّقك", "the merchant's own choices");
  assert.equal(mine.payload.invoice.showSku, true);
  const sheetOrder = mine.payload.order;
  assert.equal(sheetOrder.orderNumber, delivered.orderNumber);
  assert.equal(sheetOrder.totalIqd, 23_000);
  assert.deepEqual(
    sheetOrder.items.map((item) => [item.productName, item.sku, item.quantity]),
    [["قميص", "SH-1", 2]]
  );
  for (const hidden of ["courierName", "trackingNumber", "handedOverAt"])
    assert.ok(!(hidden in sheetOrder), `${hidden} stays with the merchant`);

  const missing = await invoiceOf(a.slug, crypto.randomUUID(), owner.token);
  assert.equal(missing.status, 404);
  const missingMessage = missing.payload.error.message;
  for (const [slug, token] of [
    [a.slug, other.token],
    [b.slug, elsewhere.token],
  ]) {
    const refused = await invoiceOf(slug, delivered.id, token);
    assert.equal(refused.status, 404, JSON.stringify(refused.payload));
    const { code, message } = refused.payload.error;
    assert.deepEqual({ code, message }, { code: "RESOURCE_NOT_FOUND", message: missingMessage });
  }
  assert.equal((await invoiceOf(a.slug, delivered.id)).status, 401, "nobody signed in");

  const none = await invoiceOf(a.slug, cancelled.id, owner.token);
  assert.equal(none.status, 409, JSON.stringify(none.payload));
  assert.equal(codeOf(none), "ORDER_NOT_INVOICED");

  console.log(JSON.stringify({ suite: "customer-invoice", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
