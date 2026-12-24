/**
 * ق-483 — one price for one product, wherever a shopper of the store meets it.
 *
 * While a sale runs, these all say what he would pay at the checkout, with the list price beside
 * it where a card is drawn: the catalog, «عناصر قد تعجبك», «يُشترى معه عادة», his wishlist, the
 * back-in-stock mail he asked for, and what a search engine reads. When the sale ends they all
 * say the list price again. And the store's offers are his to stop, and to take back:
 *
 *   he stops them from «تفضيلاتي» and takes them back there; an address that said no from its own
 *   inbox stays stopped; an account with no address has nothing to choose; nobody else's session
 *   and no other store is touched.
 *
 * Run: pnpm shopper-prices:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { storefrontBuyer } from "./helpers/storefront-buyer.mjs";

const testId = `sprice-${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "shopper-prices-test-secret-only-not-for-production"
);
const { scanRestocks } = await import("../src/notifications/restock-scanner.ts");
const { storefrontSeoFor } = await import("../src/services/storefront-seo.service.ts");
const { recordUnsubscribe, isUnsubscribed } =
  await import("../src/notifications/messaging-compliance.service.ts");
const HOUR = 60 * 60 * 1000;
const LIST = 25_000;
const SALE = 20_000;

try {
  const { slug, id: storeId } = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "ShopperPrices!2026",
  });
  const category = await prisma.productCategory.create({
    data: { storeId, name: "عطور", normalizedName: "عطور" },
  });
  const make = async (sku, extra = {}) => {
    const product = await prisma.product.create({
      data: {
        storeId,
        sku: `${testId}-${sku}`,
        name: `عطر ${sku}`,
        priceIqd: LIST,
        stockQuantity: 50,
        categoryId: category.id,
        ...extra,
      },
    });
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { productId: product.id, isDefault: true },
    });
    return { ...product, variantId: variant.id };
  };
  const page = await make("page");
  const sold = await make("sold", {
    salePercent: 20,
    saleStartsAt: new Date(Date.now() - HOUR),
    saleEndsAt: new Date(Date.now() + HOUR),
  });
  const buyer = storefrontBuyer({ request, prisma, base, slug, testId, password: "Shopper!2026x" });
  const who = await buyer.shopper(1);
  const customer = await prisma.customer.findFirstOrThrow({ where: { storeId, isGuest: false } });
  // Three orders carried both: «يُشترى معه عادة».
  for (const n of [1, 2, 3])
    await prisma.storeOrder.create({
      data: {
        storeId,
        customerId: customer.id,
        orderNumber: `${testId}-${n}`,
        status: "completed",
        source: "storefront",
        customerName: "زبون",
        paymentMethodCode: "cod",
        subtotalIqd: LIST * 2,
        totalIqd: LIST * 2,
        items: {
          create: [page, sold].map((product) => ({
            productId: product.id,
            variantId: product.variantId,
            productName: product.name,
            quantity: 1,
            unitPriceIqd: LIST,
            lineTotalIqd: LIST,
          })),
        },
      },
    });
  const saved = await request(`/store/${slug}/account/wishlist`, {
    method: "POST",
    token: who.token,
    body: { variantId: sold.variantId, notifyOnRestock: true },
  });
  assert.ok([200, 201].includes(saved.status), JSON.stringify(saved.payload));

  /** What each place says `sold` costs: [now, the list price beside it]. */
  const said = async () => {
    const get = async (path, token) => (await request(`/store/${slug}${path}`, { token })).payload;
    const mine = (rows) => rows.find((row) => (row.productId ?? row.id) === sold.id);
    const card = mine((await get("/products")).products);
    const related = mine((await get(`/products/${page.id}/related`)).related);
    const together = mine((await get(`/products/${page.id}/recommendations`)).recommendations);
    const wish = mine((await get("/account/wishlist", who.token)).items);
    const seo = await storefrontSeoFor(`/store/${slug}/products/${sold.id}`, "https://x.test");
    return {
      card: [card.minPriceIqd, card.listPriceIqd],
      related: [related.priceIqd, related.listPriceIqd],
      together: [together.priceIqd, together.listPriceIqd],
      wishlist: [wish.priceIqd, wish.listPriceIqd],
      search: seo.jsonLd[0].offers.price,
    };
  };
  const everywhere = (now, list) => ({
    card: [now, list],
    related: [now, list],
    together: [now, list],
    wishlist: [now, list],
    search: now,
  });
  assert.deepEqual(await said(), everywhere(SALE, LIST), "the sale's price everywhere");

  await prisma.notificationSettings.upsert({
    where: { storeId },
    create: { storeId, isEnabled: true, marketingDailyCap: 200 },
    update: { isEnabled: true, marketingDailyCap: 200 },
  });
  await scanRestocks();
  const mail = await prisma.notificationOutbox.findFirstOrThrow({
    where: { storeId, eventType: "stock.back_in_stock" },
  });
  assert.equal(mail.payload.priceIqd, SALE, "the mail he asked for says the same price");

  await prisma.product.update({
    where: { id: sold.id },
    data: { saleEndsAt: new Date(Date.now() - 60_000) },
  });
  assert.deepEqual(await said(), everywhere(LIST, null), "the sale over, the list price returns");

  // ── «عروض المتجر» ──────────────────────────────────────────────────────────
  const url = `/store/${slug}/account/preferences`;
  const choose = (optIn, token = who.token) =>
    request(`${url}/marketing`, { method: "PUT", token, body: { optIn } });
  const reads = async () => {
    const { preferences } = (await request(url, { token: who.token })).payload;
    return [preferences.marketingOptIn.value, preferences.marketingChange];
  };
  const { email } = customer;
  assert.ok(email, "the shopper gave an address");
  assert.deepEqual(await reads(), [true, "free"]);
  const stopped = await choose(false);
  assert.equal(stopped.status, 200, JSON.stringify(stopped.payload));
  assert.equal(stopped.payload.preferences.marketingOptIn.value, false);
  assert.equal(await isUnsubscribed(storeId, email), true, "the sender reads the same word");
  assert.equal((await choose(false)).status, 200, "said twice is said once");
  assert.equal((await choose(true)).status, 200, "and he takes them back there");
  assert.equal(await isUnsubscribed(storeId, email), false);
  assert.deepEqual(await reads(), [true, "free"]);

  await choose(false);
  await recordUnsubscribe(storeId, email, "link"); // and then from the message itself
  assert.deepEqual(await reads(), [false, "stopped_by_mail"]);
  const refused = await choose(true);
  assert.equal(refused.status, 409, JSON.stringify(refused.payload));
  assert.equal(refused.payload.error.code, "MARKETING_STOPPED_BY_MAIL");
  assert.equal(await isUnsubscribed(storeId, email), true, "the inbox's own word stands");

  await prisma.customer.update({ where: { id: customer.id }, data: { email: null } });
  assert.deepEqual((await reads())[1], "no_email");
  assert.equal((await choose(false)).status, 409, "no address, nothing to choose");
  assert.equal((await choose(true, null)).status, 401, "behind his own session");
  assert.equal(
    (
      await request(`${url}/marketing`, {
        method: "PUT",
        token: who.token,
        body: { optIn: "yes" },
      })
    ).status,
    422
  );

  console.log(JSON.stringify({ suite: "shopper-prices", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
