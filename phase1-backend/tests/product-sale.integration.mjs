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
 *   ق-557: the till's list, its search and its scan, and the search of a manual order, carry the
 *   cuts that run or are still to come, a deal's included, and `livePriceIqd` reads them to the
 *   same dinar as the database at every moment.
 *
 * Run: pnpm product-sale:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { livePriceIqd } from "../../shared/merchant/live-price.ts";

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

  // ── ق-557: one price at the shop, the till and the manual order, now and later ──
  const campaign = await prisma.marketCampaign.create({
    data: {
      ...{ slug: `${testId}-c`, title: "أسبوع", isPublished: true },
      ...{ startsAt: new Date(at(-5 * HOUR)), endsAt: new Date(at(9 * HOUR)) },
    },
  });
  const dealIn = async (from, to, percentOff, status = "approved") => {
    const window = { startsAt: new Date(at(from * HOUR)), endsAt: new Date(at(to * HOUR)) };
    const slot = await prisma.marketDealSlot.create({
      data: { campaignId: campaign.id, ...window },
    });
    const { id: storeId } = await prisma.store.findUniqueOrThrow({ where: { slug: a.slug } });
    await prisma.marketDeal.create({
      data: { slotId: slot.id, storeId, productId: product.id, percentOff, status },
    });
  };
  await dealIn(-4, -3, 60); // over
  await dealIn(-0.5, 0.5, 10); // smaller than the sale beside it
  await dealIn(2, 4, 35); // to come, after the sale's end
  await dealIn(2, 4, 80, "pending"); // nobody said yes
  const fromTill = async () => {
    const q = encodeURIComponent("عطر");
    const paths = [
      "/catalog/products?limit=50",
      `/pos/products?q=${q}`,
      `/pos/scan?code=${stamp}-sale`,
    ];
    const answers = await Promise.all(paths.map((path) => call(a, path)));
    return answers.map(({ status, payload }) => {
      assert.equal(status, 200, JSON.stringify(payload));
      return payload.products.find((row) => row.id === product.id);
    });
  };
  const held = await fromTill();
  assert.equal((await quoted()).cart, 20_000);
  for (const row of held) assert.equal(livePriceIqd(row.variants[0].priceIqd, row.cuts), 20_000);
  for (const hours of [-3.5, 0, 0.75, 1.5, 3, 5]) {
    const moment = new Date(Date.now() + hours * HOUR);
    for (const list of [25_000, 333, 1, 999_999_999]) {
      const [row] =
        await prisma.$queryRaw`SELECT codiq_live_price(${product.id}::uuid, ${list}::int, ${moment}) AS price`;
      for (const { cuts } of hours < 0 ? [] : held)
        assert.equal(
          livePriceIqd(list, cuts, moment.getTime()),
          Number(row.price),
          `${hours}h ${list}`
        );
    }
  }
  assert.ok(
    held.every(({ cuts }) => cuts.length === 3),
    "what is over is not carried"
  );
  await prisma.marketDeal.deleteMany({ where: { productId: product.id } });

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
