/**
 * Ideas study ك-4 — a product's scheduled sale: a percentage off between two instants, and the
 * price comes back by itself.
 *
 *   the merchant sets 20% off for a window; while it runs the storefront list, the product page
 *   and the cart all quote the lower price (the list and the page also say what it comes back to,
 *   and when the sale ends), and the merchant's editor reads the sale back; a window that has not
 *   started, or has ended, changes nothing — no job needed; with an approved hourly deal at the
 *   same instant the larger percentage wins, never both; the window is refused when it ends
 *   before it starts, has already ended, or is longer than 90 days, and a percent outside 1–90;
 *   another store's product is a 404; clearing the sale brings the list price back.
 *
 * Run: pnpm product-sale:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `sale-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "product-sale-test-secret-only-not-for-production"
);
const stamp = String(Date.now()).slice(-7);
const codeOf = (answer) => answer.payload?.error?.code ?? answer.payload?.code;
const HOUR = 60 * 60 * 1000;
const at = (offset) => new Date(Date.now() + offset).toISOString();

try {
  const a = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${stamp}7`,
    password: "ProductSaleA!2026",
  });
  const b = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: `+96477${stamp}8`,
    password: "ProductSaleB!2026",
  });
  const call = (who, path, method = "GET", body) =>
    request(`/merchant/stores/${who.slug}${path}`, {
      method,
      token: who.token,
      ...(body ? { body } : {}),
    });
  const made = await call(a, "/catalog/products", "POST", {
    sku: `${stamp}-sale`,
    name: "عطر الخصم",
    priceIqd: 25_000,
    stockQuantity: 5,
    isActive: true,
  });
  assert.equal(made.status, 201, JSON.stringify(made.payload));
  const product = made.payload.product;
  const sale = (who, body) => call(who, `/catalog/products/${product.id}/sale`, "PUT", body);
  const shop = (path) => request(`/store/${a.slug}${path}`);
  const quoted = async () => {
    const card = (await shop("/products")).payload.products.find((row) => row.id === product.id);
    const page = (await shop(`/products/${product.id}`)).payload.product;
    // A fresh guest cart each time (no cookie sent): its line is priced now.
    const cart = await request(`/store/${a.slug}/cart/items`, {
      method: "POST",
      body: { productId: product.id, quantity: 1 },
    });
    return {
      card: [card.minPriceIqd, card.listPriceIqd, Boolean(card.saleEndsAt)],
      page: [page.variants[0].priceIqd, page.variants[0].listPriceIqd, Boolean(page.saleEndsAt)],
      cart: cart.payload.cart.items[0].priceSnapshotIqd,
    };
  };

  // ── running now: every quote is 20% lower, and says what it comes back to ──
  const running = await sale(a, { percent: 20, startsAt: at(-HOUR), endsAt: at(2 * HOUR) });
  assert.equal(running.status, 200, JSON.stringify(running.payload));
  assert.equal(running.payload.product.sale.percent, 20);
  assert.deepEqual(await quoted(), {
    card: [20_000, 25_000, true],
    page: [20_000, 25_000, true],
    cart: 20_000,
  });
  const editor = (await call(a, `/catalog/products/${product.id}`)).payload.product;
  assert.equal(editor.sale.percent, 20, "the editor reads the sale back");
  assert.equal(editor.priceIqd, 25_000, "the list price itself is untouched");

  // ── not started yet, and already over: the list price, with no job to run ──
  await sale(a, { percent: 20, startsAt: at(HOUR), endsAt: at(3 * HOUR) });
  assert.deepEqual(await quoted(), {
    card: [25_000, null, false],
    page: [25_000, null, false],
    cart: 25_000,
  });
  await prisma.product.update({
    where: { id: product.id },
    data: {
      saleStartsAt: new Date(Date.now() - 3 * HOUR),
      saleEndsAt: new Date(Date.now() - HOUR),
    },
  });
  assert.equal((await quoted()).cart, 25_000, "the price came back by itself");

  // ── the checkout's own read (codiq_live_price) agrees, and a deal never stacks ──
  await sale(a, { percent: 20, startsAt: at(-HOUR), endsAt: at(HOUR) });
  const [{ price }] =
    await prisma.$queryRaw`SELECT codiq_live_price(${product.id}::uuid, 25000, now()) AS price`;
  assert.equal(Number(price), 20_000);
  const deal = await prisma.$queryRaw`
    SELECT
      greatest(10::int, codiq_live_sale_percent(${product.id}::uuid, now())) AS smaller_deal,
      greatest(30::int, codiq_live_sale_percent(${product.id}::uuid, now())) AS larger_deal`;
  assert.deepEqual(
    [deal[0].smaller_deal, deal[0].larger_deal],
    [20, 30],
    "the larger percentage wins — 20% sale with a 10% deal stays 20%, never 30%"
  );

  // ── refused windows and percentages ──
  const refused = [
    [{ percent: 20, startsAt: at(2 * HOUR), endsAt: at(HOUR) }, "PRODUCT_SALE_WINDOW"],
    [{ percent: 20, startsAt: at(-3 * HOUR), endsAt: at(-HOUR) }, "PRODUCT_SALE_WINDOW"],
    [{ percent: 20, startsAt: at(0), endsAt: at(91 * 24 * HOUR) }, "PRODUCT_SALE_WINDOW"],
    [{ percent: 0, startsAt: at(0), endsAt: at(HOUR) }, "VALIDATION_FAILED"],
    [{ percent: 91, startsAt: at(0), endsAt: at(HOUR) }, "VALIDATION_FAILED"],
  ];
  for (const [body, code] of refused) {
    const answer = await sale(a, body);
    assert.equal(answer.status, 422, JSON.stringify(answer.payload));
    assert.equal(codeOf(answer), code, JSON.stringify(body));
  }
  const foreign = await sale(b, { percent: 20, startsAt: at(0), endsAt: at(HOUR) });
  assert.equal(foreign.status, 404, "another store's product");
  await assert.rejects(
    prisma.product.update({ where: { id: product.id }, data: { saleEndsAt: null } }),
    "the database keeps the three columns together"
  );

  // ── cleared: the list price everywhere ──
  const cleared = await call(a, `/catalog/products/${product.id}/sale`, "DELETE");
  assert.equal(cleared.status, 200, JSON.stringify(cleared.payload));
  assert.equal(cleared.payload.product.sale, null);
  assert.deepEqual(await quoted(), {
    card: [25_000, null, false],
    page: [25_000, null, false],
    cart: 25_000,
  });

  console.log(JSON.stringify({ suite: "product-sale", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
