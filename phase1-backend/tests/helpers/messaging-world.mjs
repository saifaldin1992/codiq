/**
 * The world the messaging suites share: merchant A with two stores (A, A2) and a session bound to
 * each, merchant B, an employee of A with `messages.reply` and one without, two market shoppers
 * with a Baghdad address — and `buy(who, m)` to place a market order.
 *
 * Built over HTTP the way people build it, so each suite tests from the same starting line.
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./register-merchant.js";
import { cookieBrowser } from "./cookie-browser.mjs";
import { seedListedStore } from "./market-store.mjs";
import { addHomeAddress, registerTestShopper } from "./market-shopper.mjs";

export async function messagingWorld({ prisma, base, testId, digits }) {
  const created = { stores: [] };
  /** A browser of its own (cookies kept), signed in by a bearer token when one is given. */
  function client(bearer) {
    const browser = cookieBrowser(base);
    const auth = bearer ? { authorization: `Bearer ${bearer}` } : {};
    return {
      request: (path, options = {}) =>
        browser.request(path, { ...options, headers: { ...auth, ...(options.headers ?? {}) } }),
    };
  }
  async function storeFor(merchantId, label) {
    const { store, product } = await seedListedStore(prisma, { merchantId, testId, label });
    created.stores.push(store.id);
    return { store, product };
  }
  async function merchant(label, n) {
    const email = `${testId}.${label}@codiq.test`;
    const reg = await registerMerchantDirect({
      ownerName: "تاجر",
      businessName: "متجر",
      phone: `+9647${n}${digits}6`.slice(0, 14),
      email,
      password: "MarketMessages!2026",
    });
    assert.equal(reg.status, 201, JSON.stringify(reg.payload));
    const merchantId = reg.payload.account.id;
    const first = await storeFor(merchantId, label);
    const token = (
      await client().request("/auth/merchant/login", {
        method: "POST",
        body: { identifier: email, password: "MarketMessages!2026" },
      })
    ).payload.accessToken;
    return { ...first, merchantId, email, token, api: client(token) };
  }
  const A = await merchant("a", 5);
  const B = await merchant("b", 8);
  // The same merchant's second store, and a session bound to it.
  const A2 = await storeFor(A.merchantId, "a2");
  const switched = await A.api.request("/merchant/stores/switch", {
    method: "POST",
    body: { storeSlug: A2.store.slug },
  });
  assert.equal(switched.status, 200, JSON.stringify(switched.payload));
  A2.merchantId = A.merchantId;
  A2.api = client(switched.payload.accessToken);
  // A's session again: login binds the first store, but say so rather than trust it.
  const back = await A2.api.request("/merchant/stores/switch", {
    method: "POST",
    body: { storeSlug: A.store.slug },
  });
  A.api = client(back.payload.accessToken);

  async function employee(m, label, grant) {
    const email = `${testId}.${label}@codiq.test`;
    const made = await m.api.request(`/merchant/stores/${m.store.slug}/team`, {
      method: "POST",
      body: {
        email,
        displayName: "موظف",
        temporaryPassword: `msg-${label}-temp-pass-2026`,
        roleCode: "store_staff",
      },
    });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    if (grant) {
      const granted = await m.api.request(
        `/merchant/stores/${m.store.slug}/team/${made.payload.membership.id}/overrides`,
        {
          method: "PUT",
          body: { overrides: [{ permissionCode: "messages.reply", effect: "allow" }] },
        }
      );
      assert.equal(granted.status, 200, JSON.stringify(granted.payload));
    }
    await prisma.staff.updateMany({
      where: { email },
      data: { passwordSetByProvisionerAt: null },
    });
    const login = await client().request(`/auth/staff/stores/${m.store.slug}/login`, {
      method: "POST",
      body: { email, password: `msg-${label}-temp-pass-2026` },
    });
    assert.ok(login.payload?.accessToken, JSON.stringify(login.payload));
    return client(login.payload.accessToken);
  }
  const staffA = await employee(A, "staffa", true);
  const staffNoCode = await employee(A, "staffn", false);

  async function shopperWithAddress(n) {
    const api = client();
    const phone = `+9647${n}${digits}4`.slice(0, 14);
    const signed = await registerTestShopper(api.request, prisma, phone);
    const address = await addHomeAddress(api.request, prisma, phone);
    return { api, id: signed.shopper.id, email: signed.email, address };
  }
  const shopper = await shopperWithAddress(7);
  const stranger = await shopperWithAddress(9);
  let seq = 0;
  async function buy(who, m) {
    await who.api.request("/market/cart/items", {
      method: "POST",
      body: { productId: m.product.id, quantity: 1 },
    });
    const placed = await who.api.request(`/market/checkout/${m.store.slug}`, {
      method: "POST",
      body: { addressId: who.address.id },
      headers: { "idempotency-key": `${testId}-order-${++seq}-idempotency` },
    });
    assert.equal(placed.status, 201, JSON.stringify(placed.payload));
    return placed.payload.order;
  }
  /** Unlists the suite's stores, so the market's lists stay as the other suites expect them. */
  async function unlist() {
    await prisma.store
      .updateMany({
        where: { id: { in: created.stores } },
        data: { marketStatus: "unlisted", marketStatusAt: new Date() },
      })
      .catch(() => undefined);
  }
  /** The platform's owner, registered and signed in (the first owner may register in tests). */
  async function platformOwner() {
    const email = `${testId}.owner@codiq.test`;
    const password = "OwnerPass123!Strong";
    await client().request("/auth/platform/register", {
      method: "POST",
      body: { email, password, displayName: "مالك" },
    });
    const signed = await client().request("/auth/platform/login", {
      method: "POST",
      body: { email, password },
    });
    return { ...client(signed.payload.accessToken), email };
  }
  return { client, A, B, A2, staffA, staffNoCode, shopper, stranger, buy, unlist, platformOwner };
}
