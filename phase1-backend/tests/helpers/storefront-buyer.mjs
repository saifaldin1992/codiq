/**
 * A store's own shopper, for integration tests: registered with an address, and a cash checkout
 * that returns the raw answer (a refusal is something a test wants to read, not an exception).
 */
import assert from "node:assert/strict";

export function storefrontBuyer({ request, prisma, base, slug, testId, password }) {
  let seq = 0;
  const shopper = async (n) => {
    const phone = `+9647${String(Date.now() + n).slice(-9)}`;
    const registered = await request(`/store/${slug}/account/register`, {
      method: "POST",
      body: { phone, email: `${testId}.s${n}@codiq.test`, password, fullName: `زبون ${n}` },
    });
    assert.equal(registered.status, 201, JSON.stringify(registered.payload));
    const token = registered.payload.accessToken;
    const address = await request(`/store/${slug}/account/addresses`, {
      method: "POST",
      token,
      body: {
        recipientName: `زبون ${n}`,
        landmark: "شارع 1",
        city: "Baghdad",
        governorate: "Baghdad",
        phoneContact: phone,
        isDefault: true,
      },
    });
    assert.equal(address.status, 201, JSON.stringify(address.payload));
    return { token, addressId: address.payload.address.id };
  };
  const add = async (who, productId, variantId, quantity) => {
    const added = await request(`/store/${slug}/cart/items`, {
      method: "POST",
      token: who.token,
      body: { productId, variantId, quantity },
    });
    assert.ok([200, 201].includes(added.status), JSON.stringify(added.payload));
  };
  const pay = async (who, fields = {}, headers = {}) => {
    seq += 1;
    const cart = await request(`/store/${slug}/cart`, { token: who.token });
    await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
    const response = await fetch(`${base}/store/${slug}/checkout`, {
      method: "POST",
      headers: {
        origin: base,
        authorization: `Bearer ${who.token}`,
        "content-type": "application/json",
        "idempotency-key": `${testId}-key-${String(seq).padStart(4, "0")}`,
        ...headers,
      },
      body: JSON.stringify({
        cartVersion: cart.payload.cart.version,
        addressId: who.addressId,
        paymentMethodCode: "cod",
        ...fields,
      }),
    });
    return { status: response.status, payload: await response.json() };
  };
  return { shopper, add, pay };
}
