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
