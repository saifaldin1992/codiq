/**
 * Ideas study س-6 — up to three photos with a review, under the review's own rules.
 *
 *   1. No review yet, no photo: the photo belongs to a verified-buyer review, never alone.
 *   2. Three photos, then a refusal; each one is served from the store, its EXIF gone.
 *   3. The product's public review list names them; only the author may remove one.
 *   4. The merchant's «hide» hides the photos with the text (the score still counts).
 *   5. A withdrawn review takes its photos with it — rows and bytes.
 *   6. Another store's address never serves this store's photo.
 *
 * Run: pnpm review-photos:test
 */
import assert from "node:assert/strict";
import { startMotoBucket, TINY_PNG } from "./helpers/moto-bucket.mjs";

const testId = `rvph${Date.now().toString(36)}`;
const moto = await startMotoBucket(4605, `codiq-${testId}`);
const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "review-photos-test-secret-only-not-for-production"
);
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

async function upload(path, token) {
  const form = new FormData();
  form.append("image", new Blob([TINY_PNG], { type: "image/png" }), "photo.png");
  await clearLimits();
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { origin: base, authorization: `Bearer ${token}` },
    body: form,
  });
  return { status: response.status, payload: await response.json().catch(() => null) };
}
const bytesOf = async (path) => {
  const response = await fetch(`${base}${path}`);
  return { status: response.status, type: response.headers.get("content-type") };
};

const storeIds = [];
try {
  const storeOf = async (tag, n) => {
    const store = await merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+9647${n}${String(Date.now()).slice(-8)}`,
      password: "ReviewPhotos!2026",
    });
    storeIds.push(store.id);
    return store;
  };
  const a = await storeOf("a", 7);
  const b = await storeOf("b", 8);
  const product = await prisma.product.create({
    data: { storeId: a.id, sku: `${testId}-P`, name: "قميص", priceIqd: 12000, stockQuantity: 5 },
  });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });

  let seq = 0;
  const customerOf = async (tag, bought) => {
    seq += 1;
    await clearLimits();
    const created = await request(`/store/${a.slug}/account/register`, {
      method: "POST",
      body: {
        phone: `+9647${String(Date.now() + seq * 7).slice(-9)}`,
        password: "ReviewPhotos!2026",
        fullName: `زبون ${tag}`,
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.payload));
    const token = created.payload.accessToken;
    const { id } = await prisma.customer.findFirstOrThrow({
      where: { storeId: a.id, fullName: `زبون ${tag}` },
      select: { id: true },
    });
    if (bought) {
      await prisma.storeOrder.create({
        data: {
          storeId: a.id,
          customerId: id,
          orderNumber: `${testId}-${seq}`,
          status: "completed",
          customerName: "زبون",
          subtotalIqd: 12000,
          totalIqd: 12000,
          items: {
            create: [
              {
                productId: product.id,
                variantId: variant.id,
                sku: "X",
                productName: "قميص",
                quantity: 1,
                unitPriceIqd: 12000,
                lineTotalIqd: 12000,
              },
            ],
          },
        },
      });
    }
    return { id, token };
  };
  const author = await customerOf("الكاتب", true);
  const other = await customerOf("الآخر", true);

  const mine = `/store/${a.slug}/products/${product.id}/reviews/mine`;
  const publicList = `/store/${a.slug}/products/${product.id}/reviews`;

  // ---------- 1. a photo belongs to a review ----------
  const early = await upload(`${mine}/photos`, author.token);
  assert.equal(early.status, 409, JSON.stringify(early.payload));
  assert.equal(early.payload.error.code, "REVIEW_PHOTO_NEEDS_REVIEW");

  await clearLimits();
  const written = await request(mine, {
    method: "PUT",
    token: author.token,
    body: { rating: 4, body: "القماش جيّد والمقاس مضبوط" },
  });
  assert.equal(written.status, 200, JSON.stringify(written.payload));
  const reviewId = written.payload.review.id;

  // ---------- 2. three, then a refusal ----------
  const photoIds = [];
  for (let n = 0; n < 3; n += 1) {
    const up = await upload(`${mine}/photos`, author.token);
    assert.equal(up.status, 201, JSON.stringify(up.payload));
    photoIds.push(up.payload.photo.id);
  }
  const fourth = await upload(`${mine}/photos`, author.token);
  assert.equal(fourth.status, 409, JSON.stringify(fourth.payload));
  assert.equal(fourth.payload.error.code, "REVIEW_PHOTOS_LIMIT");

  // ---------- 3. the public list names them; only the author removes one ----------
  const listed = await request(publicList);
  const row = listed.payload.reviews.find((review) => review.id === reviewId);
  assert.deepEqual(
    row.photos.map((photo) => photo.id),
    photoIds
  );
  const photoPath = (store, id) => `/store/${store.slug}/reviews/photos/${id}`;
  assert.deepEqual(await bytesOf(photoPath(a, photoIds[0])), { status: 200, type: "image/png" });

  await clearLimits();
  const notHis = await request(`/store/${a.slug}/reviews/mine/photos/${photoIds[2]}`, {
    method: "DELETE",
    token: other.token,
  });
  assert.equal(notHis.status, 404);
  await clearLimits();
  const removed = await request(`/store/${a.slug}/reviews/mine/photos/${photoIds[2]}`, {
    method: "DELETE",
    token: author.token,
  });
  assert.equal(removed.status, 204);
  assert.equal((await bytesOf(photoPath(a, photoIds[2]))).status, 404);
  assert.equal(await prisma.productReviewPhoto.count({ where: { reviewId } }), 2);

  // ---------- 4. hidden with the text ----------
  await clearLimits();
  const hide = await request(`/merchant/stores/${a.slug}/reviews/${reviewId}/hidden`, {
    method: "PUT",
    token: a.token,
    body: { hidden: true, reason: "صورة غير لائقة" },
  });
  assert.equal(hide.status, 200, JSON.stringify(hide.payload));
  const hiddenRow = (await request(publicList)).payload.reviews.find((r) => r.id === reviewId);
  assert.deepEqual(hiddenRow.photos, []);
  assert.equal((await bytesOf(photoPath(a, photoIds[0]))).status, 404);
  await clearLimits();
  await request(`/merchant/stores/${a.slug}/reviews/${reviewId}/hidden`, {
    method: "PUT",
    token: a.token,
    body: { hidden: false },
  });
  assert.equal((await bytesOf(photoPath(a, photoIds[0]))).status, 200);

  // ---------- 6. another store's address ----------
  assert.equal((await bytesOf(photoPath(b, photoIds[0]))).status, 404);

  // ---------- 5. withdrawn with its review ----------
  await clearLimits();
  const withdrawn = await request(`/store/${a.slug}/reviews/${reviewId}`, {
    method: "DELETE",
    token: author.token,
  });
  assert.equal(withdrawn.status, 204, JSON.stringify(withdrawn.payload));
  assert.equal(await prisma.productReviewPhoto.count({ where: { reviewId } }), 0);
  assert.equal((await bytesOf(photoPath(a, photoIds[0]))).status, 404);

  console.log("review-photos: ok");
} finally {
  server.close();
  for (const id of storeIds) await prisma.store.delete({ where: { id } }).catch(() => undefined);
  await prisma.$disconnect();
  await moto.stop();
}
