/**
 * Phase 33 (ق-271, ق-280) — nothing is public unless it was published on purpose.
 *
 *   1. A PRODUCT THE MERCHANT ADDS IS A DRAFT (owner's decision أ): the merchant's list says so;
 *      the storefront list, its page and the cart do not know it exists;
 *   2. «نشر» PUBLISHES IT: it appears, and the moment is recorded once, by the database;
 *   3. HIDING IS NOT UN-PUBLISHING: a hidden product leaves the shop but is no draft, and showing
 *      it again keeps its first moment;
 *   4. «انشر الآن» on creation (isActive: true) is the API's deliberate publish;
 *   5. The database will not hold a live product with no moment, whatever code writes.
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `ppub-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
const { server, request, prisma } = await startTestApi(
  "product-publication-test-secret-only-not-for-production"
);

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `077${suffix}`,
    password: "PublicationPass123!Strong",
  });
  const catalog = `/merchant/stores/${store.slug}/catalog/products`;
  const publicIds = async () =>
    (await request(`/store/${store.slug}/products?limit=50`)).payload.products.map((p) => p.id);
  const momentOf = async (id) =>
    (await prisma.product.findUniqueOrThrow({ where: { id }, select: { publishedAt: true } }))
      .publishedAt;

  // 1. A new product is a draft.
  const created = await request(catalog, {
    method: "POST",
    token: store.token,
    body: { sku: `${testId}-1`, name: "منتج جديد", priceIqd: 5000, stockQuantity: 4 },
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const draft = created.payload.product;
  assert.equal(draft.isActive, false, "a new product is not live");
  assert.equal(draft.isDraft, true, "and the merchant's list calls it a draft");
  assert.equal(await momentOf(draft.id), null, "nobody has seen it");
  assert.ok(!(await publicIds()).includes(draft.id), "the storefront list does not show it");
  const page = await request(`/store/${store.slug}/products/${draft.id}`);
  assert.equal(page.status, 404, "its page does not exist for a shopper");
  const listed = await request(`${catalog}?limit=50`, { token: store.token });
  const mine = listed.payload.products.find((p) => p.id === draft.id);
  assert.equal(mine?.isDraft, true, "the merchant sees his draft in his own list");

  // 2. «نشر» publishes it, once.
  const published = await request(`${catalog}/${draft.id}`, {
    method: "PATCH",
    token: store.token,
    body: { isActive: true },
  });
  assert.equal(published.status, 200, JSON.stringify(published.payload));
  assert.equal(published.payload.product.isDraft, false);
  const firstMoment = await momentOf(draft.id);
  assert.ok(firstMoment, "the database recorded when it went public");
  assert.ok((await publicIds()).includes(draft.id), "the shopper sees it now");
  const defaultVariant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: draft.id, isDefault: true },
    select: { isActive: true },
  });
  assert.equal(defaultVariant.isActive, true, "its default variant went live with it");

  // 3. Hiding is not un-publishing.
  const hidden = await request(`${catalog}/${draft.id}`, {
    method: "PATCH",
    token: store.token,
    body: { isActive: false },
  });
  assert.equal(hidden.payload.product.isDraft, false, "a hidden product is no draft");
  assert.ok(!(await publicIds()).includes(draft.id), "and it left the shop");
  await request(`${catalog}/${draft.id}`, {
    method: "PATCH",
    token: store.token,
    body: { isActive: true },
  });
  assert.equal(
    (await momentOf(draft.id))?.getTime(),
    firstMoment.getTime(),
    "showing it again keeps the first moment"
  );

  // 4. Publishing on creation is a deliberate act.
  const now = await request(catalog, {
    method: "POST",
    token: store.token,
    body: { sku: `${testId}-2`, name: "منشور فوراً", priceIqd: 6000, isActive: true },
  });
  assert.equal(now.payload.product.isDraft, false);
  assert.ok((await publicIds()).includes(now.payload.product.id));

  // 5. The database holds the rule.
  await prisma.$executeRaw`UPDATE products SET published_at = NULL WHERE id = ${draft.id}::uuid`;
  assert.ok(await momentOf(draft.id), "a live product cannot lose its moment");
  const [{ orphans }] = await prisma.$queryRaw`
    SELECT count(*)::int AS orphans FROM products WHERE is_active AND published_at IS NULL`;
  assert.equal(orphans, 0, "no live product anywhere lacks a moment");

  console.log(JSON.stringify({ suite: "product-publication", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
