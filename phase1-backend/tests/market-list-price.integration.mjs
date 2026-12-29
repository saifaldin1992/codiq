/**
 * المرحلة 23 — the market's product cards: the right price, without paying for it per variant.
 *
 * Measured on the load database (1,000 stores, 20,000 products): a search for «عطر» matched
 * 2,000 products and took ~590 ms, 490 of them in codiq_live_price() — called twice for every
 * variant (min and max), each call two sub-queries for the live deal and the live sale. Fifty
 * shoppers searching at once got 6 answers a second, the median after seven seconds.
 *
 * 1. The card's «from» and «to» prices are what codiq_live_price() says for the cheapest and
 *    dearest variant — under a store sale, under an hourly deal, and under both (the larger
 *    discount wins), for a product of three options at three prices.
 * 2. The statement the market list runs calls no per-row price function: the discount is read
 *    once per product from the deal it already joins and the product's own sale window.
 * 3. ق-401: a discount on the dearest price a product may carry is worked out, not refused — in
 *    the card, in the database's own function, and in a list ordered by price.
 *
 * 4. ق-568: a page of the whole market reads its pictures for the cards on it alone, and the options
 *    and deals once — in every order, so by price is no slower than by date.
 *
 * Run: pnpm market:price
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { pictureIn } from "./helpers/market-fields.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { listMarketProducts } = await import("../src/modules/market-catalog/products.service.ts");
const { MARKET_PRODUCT_SORTS } = await import("../src/modules/market-catalog/schema.ts");

const testId = `mlp${Date.now().toString(36)}`;
const HOUR = 3_600_000;
const now = Date.now();

const merchant = await registerMerchantDirect({
  ownerName: "تاجر",
  businessName: "متجر الأسعار",
  phone: `+9647${String(now).slice(-9)}`,
  email: `${testId}@codiq.test`,
  password: "MarketPrice!2026",
});
assert.equal(merchant.status, 201, JSON.stringify(merchant.payload));
const store = await prisma.store.create({
  data: {
    merchantId: merchant.payload.account.id,
    name: `متجر ${testId}`,
    slug: testId,
    defaultSubdomain: testId,
    marketStatus: "listed",
    marketStatusAt: new Date(),
    marketListedAt: new Date(),
  },
});

/** A product of three options: 10,000, 15,001 and 24,999 — odd prices, so rounding shows. */
async function threeOptions(label, sale) {
  const product = await prisma.product.create({
    data: {
      storeId: store.id,
      images: pictureIn(store.id),
      sku: `${testId}-${label}`,
      name: `قلادة ${testId} ${label}`,
      // ق-350: 9,999 not 10,000 — the cheapest price must leave a fraction too, or rounding
      // its discount the other way passes (the dearest, 24,999, already did).
      priceIqd: 9999,
      stockQuantity: 5,
      ...(sale
        ? {
            salePercent: sale,
            saleStartsAt: new Date(now - HOUR),
            saleEndsAt: new Date(now + HOUR),
          }
        : {}),
    },
  });
  for (const [position, priceIqd] of [
    [1, 15001],
    [2, 24999],
  ])
    await prisma.productVariant.create({
      data: {
        storeId: store.id,
        productId: product.id,
        sku: `${testId}-${label}-${position}`,
        name: `خيار ${position}`,
        priceIqd,
        stockQuantity: 5,
        position,
      },
    });
  return product;
}

const plain = await threeOptions("plain", null);
const onSale = await threeOptions("sale", 15);
const onDeal = await threeOptions("deal", 10);
const campaign = await prisma.marketCampaign.create({
  data: {
    slug: `${testId}-c`,
    title: "أسبوع",
    startsAt: new Date(now - 2 * HOUR),
    endsAt: new Date(now + 2 * HOUR),
    isPublished: true,
  },
});
const slot = await prisma.marketDealSlot.create({
  data: {
    campaignId: campaign.id,
    startsAt: new Date(now - HOUR),
    endsAt: new Date(now + HOUR),
  },
});
await prisma.marketDeal.create({
  data: {
    slotId: slot.id,
    storeId: store.id,
    productId: onDeal.id,
    percentOff: 35,
    status: "approved",
  },
});

const dearest = await prisma.product.create({
  data: {
    storeId: store.id,
    images: pictureIn(store.id),
    sku: `${testId}-dearest`,
    name: `قلادة ${testId} الأغلى`,
    priceIqd: 2_000_000_000,
    stockQuantity: 1,
    salePercent: 90,
    saleStartsAt: new Date(now - HOUR),
    saleEndsAt: new Date(now + HOUR),
  },
});

const ids = [plain.id, onSale.id, onDeal.id, dearest.id];
const truth = await prisma.$queryRaw`
  SELECT product_id::text AS id,
         min(codiq_live_price(product_id, price_iqd, now()))::int AS min_price,
         max(codiq_live_price(product_id, price_iqd, now()))::int AS max_price
    FROM product_variants WHERE product_id = ANY(${ids}::uuid[]) GROUP BY product_id`;

/** A page of the list, and the statement it runs, caught on its way to the database. */
async function caught(query) {
  const statements = [];
  const queryRaw = prisma.$queryRaw.bind(prisma);
  prisma.$queryRaw = (strings, ...values) => {
    statements.push(Array.isArray(strings) ? Prisma.sql(strings, ...values) : strings);
    return queryRaw(strings, ...values);
  };
  const { products } = await listMarketProducts(query);
  prisma.$queryRaw = queryRaw;
  const list = statements.find((sql) => /JOIN products p|FROM products p/.test(sql.text));
  assert.ok(list, "the market list statement was caught");
  return { products, list };
}
const { products, list } = await caught({ ids, limit: 24 });

try {
  const shown = Object.fromEntries(products.map((p) => [p.id, [p.priceIqd, p.maxPriceIqd]]));
  const expected = Object.fromEntries(truth.map((row) => [row.id, [row.min_price, row.max_price]]));
  assert.deepEqual(shown, expected, "each card shows the live price of its cheapest and dearest");
  assert.deepEqual(expected[plain.id], [9999, 24999], "no discount: the list prices");
  assert.deepEqual(expected[onSale.id], [8499, 21249], "15% sale, rounded in the shopper's favour");
  assert.deepEqual(expected[onDeal.id], [6499, 16249], "35% deal beats the 10% sale");
  assert.deepEqual(expected[dearest.id], [200_000_000, 200_000_000], "90% off two billion");
  const byPrice = await listMarketProducts({ q: testId, sort: "price_desc", limit: 24 });
  assert.equal(byPrice.products[0]?.id, dearest.id, "…and the list orders by it");

  const plan = await prisma.$queryRawUnsafe(
    `EXPLAIN (VERBOSE, FORMAT TEXT) ${list.text}`,
    ...list.values
  );
  const text = plan.map((row) => row["QUERY PLAN"]).join("\n");
  assert.ok(
    !/codiq_live_(price|deal_percent|sale_percent)/.test(text),
    "no per-row price function"
  );

  // ── 4. a page reads for its own cards ────────────────────────────────────
  const others = Array.from({ length: 40 }, (_, n) => ({
    ...{ id: randomUUID(), storeId: store.id, sku: `${testId}-more-${n}`, name: `سوار ${n}` },
    ...{ priceIqd: 5000 + n * 250, stockQuantity: 5 },
  }));
  await prisma.product.createMany({ data: others });
  await prisma.productImage.createMany({
    data: others.map(({ id }) => ({ productId: id, ...pictureIn(store.id).create })),
  });
  const readsOf = (node) => [
    ...(node.Alias ? [[node.Alias, node["Actual Loops"]]] : []),
    ...(node.Plans ?? []).flatMap(readsOf),
  ];
  for (const sort of MARKET_PRODUCT_SORTS) {
    const page = await caught({ sort, period: "month", limit: 10 });
    assert.equal(page.products.length, 10, sort);
    const [explained] = await prisma.$queryRawUnsafe(
      `EXPLAIN (ANALYZE, FORMAT JSON) ${page.list.text}`,
      ...page.list.values
    );
    const times = { pi: 0, pv: 0, d: 0 };
    for (const [alias, loops] of readsOf(explained["QUERY PLAN"][0].Plan))
      if (alias in times) times[alias] += loops;
    // Eleven cards (the page and the one that says there is more), and once for the order.
    assert.ok(
      times.pi <= 11 && times.pv <= 12 && times.d <= 12,
      `${sort}: ${JSON.stringify(times)}`
    );
  }
  console.log(JSON.stringify({ suite: "market-list-price", status: "passed" }));
} finally {
  await prisma.marketCampaign.delete({ where: { id: campaign.id } });
  await prisma.$disconnect();
}
