/**
 * Phase 33 (ق-271, ق-281) — a 24-hour link to a product shoppers cannot see yet.
 *
 *   1. THE MERCHANT MINTS IT for a draft: the token is shown once, and only its hash is stored;
 *   2. THE LINK SHOWS THE PAGE — default variant included — and nothing else changes: the
 *      catalog, the product's public page and search still do not know the draft exists; the
 *      answer is never cached or indexed;
 *   3. IT LIVES 24 HOURS, by the database's rule: a longer row is refused; a dead link is 410;
 *   4. IT NEVER CROSSES STORES: another store's address, or another merchant, gets nothing;
 *   5. ONCE PUBLISHED, the link says so (409 with the id), and no new link is minted.
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `pprev-${Date.now()}`;
const suffix = String(Date.now()).slice(-7);
const { server, request, prisma } = await startTestApi(
  "product-preview-test-secret-only-not-for-production"
);

try {
  const password = "PreviewLinkPass123!Strong";
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `0771${suffix}`,
    password,
  });
  const other = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: `0772${suffix}`,
    password,
  });
  const catalog = `/merchant/stores/${store.slug}/catalog/products`;
  const created = await request(catalog, {
    method: "POST",
    token: store.token,
    body: { sku: `${testId}-1`, name: "معطف قيد التجهيز", priceIqd: 45000, stockQuantity: 3 },
  });
  const draft = created.payload.product;
  assert.equal(draft.isDraft, true);

  // 1. The merchant mints a link.
  const minted = await request(`${catalog}/${draft.id}/preview-links`, {
    method: "POST",
    token: store.token,
  });
  assert.equal(minted.status, 201, JSON.stringify(minted.payload));
  const { token, expiresAt, path } = minted.payload;
  assert.equal(path, `/store/${store.slug}/preview/${token}`);
  const lifetime = new Date(expiresAt).getTime() - Date.now();
  assert.ok(lifetime > 23.9 * 3600e3 && lifetime <= 24 * 3600e3, `lives a day, not ${lifetime}`);
  const [{ raw }] = await prisma.$queryRaw`
    SELECT count(*)::int AS raw FROM product_preview_links WHERE token_hash = ${token}`;
  assert.equal(raw, 0, "the token itself is never stored");

  // 2. The link shows the page; nothing public changes.
  const preview = await request(`/store/${store.slug}/preview/${token}`);
  assert.equal(preview.status, 200, JSON.stringify(preview.payload));
  assert.equal(preview.payload.product.id, draft.id);
  assert.equal(preview.payload.product.name, "معطف قيد التجهيز");
  assert.equal(preview.payload.product.variants.length, 1, "the default variant is shown");
  assert.equal(preview.payload.product.variants[0].isDefault, true);
  assert.equal(new Date(preview.payload.preview.expiresAt).toISOString(), expiresAt);
  const headers = await previewHeaders(`/store/${store.slug}/preview/${token}`);
  assert.equal(headers.get("cache-control"), "private, no-store", "never cached");
  assert.match(headers.get("x-robots-tag") ?? "", /noindex/, "never indexed");
  const page = await request(`/store/${store.slug}/products/${draft.id}`);
  assert.equal(page.status, 404, "the product's public page still does not exist");
  const list = await request(`/store/${store.slug}/products?limit=50`);
  assert.ok(!list.payload.products.some((p) => p.id === draft.id), "nor is it listed");
  const missingImage = await request(
    `/store/${store.slug}/preview/${token}/images/00000000-0000-4000-8000-000000000000`
  );
  assert.equal(missingImage.status, 404, "only the product's own pictures");

  // 4. Never across stores.
  const elsewhere = await request(`/store/${other.slug}/preview/${token}`);
  assert.equal(elsewhere.status, 404, "the token means nothing at another store's address");
  const foreign = await request(`${catalog}/${draft.id}/preview-links`, {
    method: "POST",
    token: other.token,
  });
  assert.ok([403, 404].includes(foreign.status), `another merchant: ${foreign.status}`);
  const theirs = await request(
    `/merchant/stores/${other.slug}/catalog/products/${draft.id}/preview-links`,
    { method: "POST", token: other.token }
  );
  assert.equal(theirs.status, 404, "another store cannot mint a link to this product");
  const bogus = await request(`/store/${store.slug}/preview/not-a-real-token`);
  assert.equal(bogus.status, 404);
  assert.equal(bogus.payload.error.code, "PREVIEW_LINK_NOT_FOUND");

  // 3. Twenty-four hours, by the database's rule.
  const [{ days }] = await prisma.$queryRaw`
    INSERT INTO product_preview_links (store_id, product_id, token_hash, created_at, expires_at)
    VALUES (${store.id}::uuid, ${draft.id}::uuid, ${`${testId}-long`},
            now() + interval '1 year', now() + interval '2 years')
    RETURNING extract(epoch FROM expires_at - created_at)::int / 3600 AS days`;
  assert.equal(days, 24, "whatever a writer asks for, the database gives a day");
  await assert.rejects(
    prisma.$executeRaw`
      UPDATE product_preview_links SET expires_at = expires_at + interval '1 hour'
       WHERE token_hash = ${`${testId}-long`}`,
    /product_preview_links_lifetime/,
    "and a link cannot be stretched afterwards"
  );
  await prisma.$executeRaw`DELETE FROM product_preview_links WHERE token_hash = ${`${testId}-long`}`;
  await prisma.$executeRaw`
    UPDATE product_preview_links
       SET created_at = now() - interval '25 hours', expires_at = now() - interval '1 hour'
     WHERE product_id = ${draft.id}::uuid`;
  const dead = await request(`/store/${store.slug}/preview/${token}`);
  assert.equal(dead.status, 410, "a dead link says it died");
  assert.equal(dead.payload.error.code, "PREVIEW_LINK_EXPIRED");
  const deadImage = await request(
    `/store/${store.slug}/preview/${token}/images/00000000-0000-4000-8000-000000000000`
  );
  assert.equal(deadImage.status, 410, "and its pictures die with it");
  const again = await request(`${catalog}/${draft.id}/preview-links`, {
    method: "POST",
    token: store.token,
  });
  assert.equal(again.status, 201);
  const [{ left }] = await prisma.$queryRaw`
    SELECT count(*)::int AS left FROM product_preview_links WHERE product_id = ${draft.id}::uuid`;
  assert.equal(left, 1, "minting a new link clears the store's dead ones");

  // 5. Published: the link points at the real page; no new link.
  await request(`${catalog}/${draft.id}`, {
    method: "PATCH",
    token: store.token,
    body: { isActive: true },
  });
  const published = await request(`/store/${store.slug}/preview/${again.payload.token}`);
  assert.equal(published.status, 409);
  assert.equal(published.payload.error.code, "PRODUCT_ALREADY_PUBLISHED");
  assert.equal(published.payload.error.productId, draft.id, "so the page can go to it");
  const refused = await request(`${catalog}/${draft.id}/preview-links`, {
    method: "POST",
    token: store.token,
  });
  assert.equal(refused.status, 409, "a published product needs no preview");

  console.log(JSON.stringify({ suite: "product-preview", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}

async function previewHeaders(path) {
  const { port } = server.address();
  return (await fetch(`http://127.0.0.1:${port}${path}`)).headers;
}
