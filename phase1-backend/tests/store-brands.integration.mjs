/**
 * Ideas study ك-3 (the store's half) — brands the merchant keeps, and the shopper browses by:
 *
 *   a brand name is unique in the store whatever its case or spaces (409) and never empty (422),
 *   and a store holds at most a hundred; the merchant puts a product under one of HIS brands
 *   (another store's brand is refused) or takes it out; the list counts each brand's products;
 *   the storefront lists only brands with something on sale, narrows the catalog to one brand —
 *   in the plain list and in a search — and names the brand on the product page; deleting a brand
 *   keeps its products, without a brand; and another store neither sees nor changes the brand.
 *
 * Run: pnpm store-brands:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `brand-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "store-brands-test-secret-only-not-for-production"
);
const stamp = String(Date.now()).slice(-7);
const codeOf = (answer) => answer.payload?.error?.code ?? answer.payload?.code;

try {
  const a = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${stamp}5`,
    password: "StoreBrandsA!2026",
  });
  const b = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: `+96477${stamp}6`,
    password: "StoreBrandsB!2026",
  });
  const call = (who, path, method = "GET", body) =>
    request(`/merchant/stores/${who.slug}${path}`, {
      method,
      token: who.token,
      ...(body ? { body } : {}),
    });
  const product = async (who, sku, name, isActive = true) => {
    const made = await call(who, "/catalog/products", "POST", {
      sku,
      name,
      priceIqd: 5_000,
      stockQuantity: 3,
      isActive,
    });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    return made.payload.product;
  };
  const [shirt, scarf, draft] = [
    await product(a, `${stamp}-1`, "قميص قطن"),
    await product(a, `${stamp}-2`, "وشاح قطن"),
    await product(a, `${stamp}-3`, "قميص مسودة", false),
  ];
  const foreignProduct = await product(b, `${stamp}-4`, "قميص آخر");

  const created = await call(a, "/brands", "POST", { name: "نسيج" });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const brand = created.payload.brand;
  const twin = await call(a, "/brands", "POST", { name: "  نسيج " });
  assert.equal(twin.status, 409, JSON.stringify(twin.payload));
  assert.equal(codeOf(twin), "STORE_BRAND_NAME_TAKEN");
  assert.equal((await call(a, "/brands", "POST", { name: "   " })).status, 422);
  const other = (await call(b, "/brands", "POST", { name: "نسيج" })).payload.brand;
  assert.ok(other?.id, "another store may use the same name");

  const assign = (who, productId, brandId) =>
    call(who, `/catalog/products/${productId}/brand`, "PUT", { brandId });
  for (const id of [shirt.id, draft.id]) {
    const put = await assign(a, id, brand.id);
    assert.equal(put.status, 200, JSON.stringify(put.payload));
    assert.deepEqual(put.payload.product.brand, { id: brand.id, name: "نسيج" });
  }
  assert.equal((await assign(a, scarf.id, other.id)).status, 422, "another store's brand");
  assert.equal((await assign(b, shirt.id, other.id)).status, 404, "another store's product");
  assert.equal((await assign(a, foreignProduct.id, brand.id)).status, 404);
  const editor = await call(a, `/catalog/products/${shirt.id}`);
  assert.deepEqual(editor.payload.product.brand, { id: brand.id, name: "نسيج" });

  const listed = await call(a, "/brands");
  assert.equal(listed.status, 200, JSON.stringify(listed.payload));
  assert.equal(listed.payload.storeSlug, a.slug);
  assert.deepEqual(
    listed.payload.brands.map((row) => [row.name, row.productCount]),
    [["نسيج", 2]]
  );
  const renamed = await call(a, `/brands/${brand.id}`, "PATCH", { name: "نسيج بغداد" });
  assert.equal(renamed.status, 200, JSON.stringify(renamed.payload));
  assert.equal((await call(b, `/brands/${brand.id}`, "PATCH", { name: "x" })).status, 404);
  assert.equal((await call(b, `/brands/${brand.id}`, "DELETE")).status, 404);

  const shop = (path) => request(`/store/${a.slug}${path}`);
  const shopBrands = await shop("/brands");
  assert.equal(shopBrands.status, 200, JSON.stringify(shopBrands.payload));
  assert.deepEqual(shopBrands.payload.brands, [
    { id: brand.id, name: "نسيج بغداد", productCount: 1, agency: null },
  ]);
  const narrowed = await shop(`/products?brandId=${brand.id}`);
  assert.deepEqual(
    narrowed.payload.products.map((row) => row.id),
    [shirt.id],
    "on sale and of this brand only"
  );
  const searched = await shop(`/products?brandId=${brand.id}&q=${encodeURIComponent("قطن")}`);
  assert.deepEqual(
    searched.payload.products.map((row) => row.id),
    [shirt.id],
    "a search keeps the brand"
  );
  const page = await shop(`/products/${shirt.id}`);
  assert.deepEqual(page.payload.product.brand, { id: brand.id, name: "نسيج بغداد", agency: null });
  assert.equal((await shop(`/products?brandId=${other.id}`)).payload.products.length, 0);

  const cleared = await assign(a, draft.id, null);
  assert.equal(cleared.payload.product.brand, null);
  const gone = await call(a, `/brands/${brand.id}`, "DELETE");
  assert.equal(gone.status, 204, JSON.stringify(gone.payload));
  const kept = await prisma.product.findUnique({ where: { id: shirt.id } });
  assert.equal(kept.brandId, null, "the product stays, without a brand");
  assert.deepEqual((await shop("/brands")).payload.brands, []);

  for (let index = 0; index < 99; index += 1) {
    const made = await call(b, "/brands", "POST", { name: `علامة ${index}` });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
  }
  const over = await call(b, "/brands", "POST", { name: "الأخيرة" });
  assert.equal(over.status, 409, JSON.stringify(over.payload));
  assert.equal(codeOf(over), "STORE_BRAND_LIMIT");

  console.log(JSON.stringify({ suite: "store-brands", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
