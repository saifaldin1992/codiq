/** A merchant at work on the store's own shelf: `ask` its routes, and `add` a product of one kind. */
import assert from "node:assert/strict";

export function merchantShelf(request, { slug, token }) {
  const ask = (method, path, body, as = token) =>
    request(`/merchant/stores/${slug}${path}`, { method, token: as, body });
  const add = async (name, stockQuantity) => {
    const body = { name, priceIqd: 25000, isActive: true, stockQuantity };
    const made = await ask("POST", "/catalog/products", body);
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    return made.payload.product;
  };
  return { ask, add };
}
