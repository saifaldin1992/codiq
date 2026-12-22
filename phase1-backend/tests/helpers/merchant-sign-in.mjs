/**
 * Registers a merchant directly and signs him in through the real login route — the opening
 * every merchant-scoped integration test needs. Sign-in refuses a merchant with no store, so
 * `withStores(merchantId)` creates them in between and its result is handed back as `stores`.
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./register-merchant.js";

export async function registerAndSignInMerchant(
  request,
  { email, phone, businessName, password },
  withStores
) {
  const registered = await registerMerchantDirect({
    ownerName: "صاحب المتجر",
    businessName,
    phone,
    email,
    password,
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const merchantId = registered.payload.account.id;
  const stores = await withStores(merchantId);
  const login = await request("/auth/merchant/login", {
    method: "POST",
    body: { identifier: email, password },
  });
  assert.ok(login.payload?.accessToken, `${businessName} signs in`);
  return { merchantId, stores, token: login.payload.accessToken };
}

/** A signed-in merchant with ONE store whose slug is `${testId}-${tag}`; returns the store and token. */
export async function merchantWithOneStore(request, prisma, { testId, tag, phone, password }) {
  const { stores, token } = await registerAndSignInMerchant(
    request,
    { email: `${testId}.${tag}@codiq.test`, phone, businessName: `تاجر ${tag}`, password },
    async (merchantId) => [
      await prisma.store.create({
        data: {
          merchantId,
          name: `متجر ${tag}`,
          slug: `${testId}-${tag}`,
          defaultSubdomain: `${testId}-${tag}`,
        },
        select: { id: true, slug: true },
      }),
    ]
  );
  return { ...stores[0], token };
}

/** One page of the merchant's orders list under `params` (the list's own query names). */
export async function merchantOrders(request, { slug, token }, params = {}) {
  const query = new URLSearchParams(params).toString();
  const answer = await request(`/merchant/stores/${slug}/orders?${query}`, { token });
  assert.equal(answer.status, 200, JSON.stringify(answer.payload));
  return answer.payload.orders;
}

/** Makes the store's orders straight in the database: numbered `${prefix}-1`, `-2`…, 5 000 IQD. */
export function storeOrderMaker(prisma, storeId, prefix) {
  let seq = 0;
  return (fields = {}) => {
    seq += 1;
    return prisma.storeOrder.create({
      data: {
        storeId,
        orderNumber: `${prefix}-${seq}`,
        customerName: "زبون",
        // One amount given is the whole order: goods of that price and nothing else (ق-401).
        subtotalIqd: fields.totalIqd ?? 5000,
        totalIqd: fields.subtotalIqd ?? 5000,
        source: "storefront",
        ...fields,
      },
    });
  };
}
