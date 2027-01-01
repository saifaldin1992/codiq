/**
 * A stranger's whole purchase in one store, as the load tests make it: one product in a cart
 * from his own address, then «اطلب» as a guest paying cash on delivery in Baghdad.
 * `cookies` and `headers`: what his browser says besides, with the order.
 * Answers { stage: "cart" | "checkout", status, payload }.
 */
import { cookieBrowser } from "./cookie-browser.mjs";

export async function guestPurchase({ base, prefix = "", ip, slug, productId, n, key, ...said }) {
  const browser = cookieBrowser(base, said.cookies);
  const send = (path, init) =>
    browser.request(`${prefix}${path}`, {
      ...init,
      headers: { "cf-connecting-ip": ip, ...init.headers },
    });
  const added = await send(`/store/${slug}/cart/items`, {
    method: "POST",
    body: { productId, quantity: 1 },
  });
  if (added.status !== 200) return { stage: "cart", ...added };
  const phone = `0790${String(1000000 + (n % 9000000)).slice(-7)}`;
  const placed = await send(`/store/${slug}/checkout/guest`, {
    method: "POST",
    headers: { "idempotency-key": key, ...said.headers },
    body: {
      cartVersion: added.payload.cart.version,
      fullName: `متسوّق ${n}`,
      phone,
      address: {
        recipientName: `متسوّق ${n}`,
        landmark: "حي المنصور، شارع ١٤",
        city: "بغداد",
        governorate: "Baghdad",
        phoneContact: phone,
      },
      paymentMethodCode: "cod",
    },
  });
  return { stage: "checkout", ...placed };
}

/**
 * The stage both checkout load suites stand on: the real app on a free port, strangers trusted
 * by their own CF-Connecting-IP (so the per-address limits stay real), one merchant, and a
 * `shop(n)` that opens a store of his with Baghdad delivery and one product of `stock` units.
 */
export async function checkoutStage(label) {
  process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
  process.env.CODIQ_TRUSTED_EDGE = "cloudflare";
  const { assertSafeTestDatabaseUrl } = await import("./test-database-guard.ts");
  assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
  const { registerMerchantDirect } = await import("./register-merchant.js");
  const { createApp } = await import("../../src/http/app.ts");
  const { prisma } = await import("../../src/db/prisma.ts");
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const testId = `${label}-${Date.now()}`;
  const merchant = await registerMerchantDirect({
    ownerName: "صاحب المتجر",
    businessName: `متجر ${label}`,
    phone: `+9647${String(Date.now()).slice(-9)}`,
    email: `${testId}.merchant@codiq.test`,
    password: "LoadMerchant!2026",
  });
  if (merchant.status !== 201) throw new Error(JSON.stringify(merchant.payload));
  const shop = async (n, stock) => {
    const store = await prisma.store.create({
      data: {
        merchantId: merchant.payload.account.id,
        name: `متجر ${n}`,
        slug: `${testId}-${n}`,
        defaultSubdomain: `${testId}-${n}`,
      },
    });
    await prisma.deliveryRate.create({
      data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
    });
    const product = await prisma.product.create({
      data: {
        storeId: store.id,
        sku: `${label}-${n}`,
        name: "قميص",
        priceIqd: 20000,
        stockQuantity: stock,
        lowStockThreshold: 0,
      },
    });
    return { store, product };
  };
  const close = async () => {
    server.close();
    await prisma.$disconnect();
  };
  return { base, prisma, testId, shop, close };
}
