/**
 * A store as it is on its first day: signed up the way a stranger signs up, with one product and
 * no setting touched — and a guest who orders from it.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieBrowser } from "./cookie-browser.mjs";

export function firstDayStores({ prisma, base, request, testId }) {
  const digits = String(Date.now()).slice(-7);
  const password = "FirstDayPass!2026Strong";

  /** Signs up as a stranger does, and signs in. */
  async function signUp(tag, n) {
    const slug = `${testId}-${tag}`;
    const email = `${testId}.${tag}@codiq.test`;
    const registered = await request("/public/merchants/register", {
      method: "POST",
      body: {
        ownerName: "صاحب المتجر",
        businessName: `متجر ${tag}`,
        storeName: `متجر ${tag}`,
        storeSlug: slug,
        email,
        phone: `+96477${n}${digits}`,
        password,
      },
    });
    assert.equal(registered.status, 201, JSON.stringify(registered.payload));
    const store = await prisma.store.findUniqueOrThrow({ where: { slug } });
    await prisma.merchant.update({
      where: { id: store.merchantId },
      data: { approvalStatus: "approved" },
    });
    await prisma.store.update({ where: { id: store.id }, data: { isActive: true } });
    const login = await request("/auth/merchant/login", {
      method: "POST",
      body: { identifier: email, password },
    });
    assert.ok(login.payload?.accessToken, JSON.stringify(login.payload));
    return { id: store.id, slug, email, token: login.payload.accessToken };
  }

  /** One guest's order to `governorate`, from an empty cart to «تم الطلب». */
  async function guestOrder(store, productId, governorate, n) {
    const shopper = cookieBrowser(base);
    await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
    const added = await shopper.request(`/store/${store.slug}/cart/items`, {
      method: "POST",
      body: { productId, quantity: 1 },
    });
    assert.equal(added.status, 200, JSON.stringify(added.payload));
    const phone = `0781${String(Number(digits) + n)
      .slice(-7)
      .padStart(7, "0")}`;
    return shopper.request(`/store/${store.slug}/checkout/guest`, {
      method: "POST",
      headers: { "idempotency-key": randomUUID() },
      body: {
        cartVersion: added.payload.cart.version,
        fullName: "زينب كاظم",
        phone,
        address: {
          recipientName: "زينب كاظم",
          phoneContact: phone,
          governorate,
          city: "المركز",
          fullAddress: "شارع ٦٢، دار ٤",
        },
        paymentMethodCode: "cod",
      },
    });
  }

  /** A product on sale, by the merchant's own form. */
  async function addProduct(store, more = {}) {
    const answer = await request(`/merchant/stores/${store.slug}/catalog/products`, {
      method: "POST",
      token: store.token,
      body: {
        sku: `P-${randomUUID().slice(0, 8)}`,
        name: "مصباح",
        priceIqd: 20000,
        stockQuantity: 5,
        isActive: true,
        ...more,
      },
    });
    assert.equal(answer.status, 201, JSON.stringify(answer.payload));
    return answer.payload.product;
  }

  return { signUp, addProduct, guestOrder };
}
