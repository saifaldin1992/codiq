/**
 * A store listed in the market for tests: delivers to Baghdad for 3,000 and sells one product.
 * Made straight in the database — the listing flow itself is proven in market-stores.integration.
 */
export async function seedListedStore(
  prisma,
  { merchantId, testId, label, priceIqd = 10000, stockQuantity = 50 }
) {
  const now = new Date();
  const store = await prisma.store.create({
    data: {
      merchantId,
      name: `متجر ${testId} ${label}`,
      slug: `${testId}-${label}`,
      defaultSubdomain: `${testId}-${label}`,
      marketStatus: "listed",
      marketStatusAt: now,
      marketListedAt: now,
    },
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: {
      storeId: store.id,
      sku: `${testId}-${label}`,
      name: `منتج ${label}`,
      priceIqd,
      stockQuantity,
    },
  });
  return { store, product };
}
