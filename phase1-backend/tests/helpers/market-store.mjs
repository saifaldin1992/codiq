/**
 * A store listed in the market for tests: delivers to Baghdad for 3,000 and sells one product.
 * Made straight in the database — the listing flow itself is proven in market-stores.integration.
 */
import { pictureIn } from "./market-fields.mjs";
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
      images: pictureIn(store.id),
      sku: `${testId}-${label}`,
      name: `منتج ${label}`,
      priceIqd,
      stockQuantity,
    },
  });
  return { store, product };
}

/** A new merchant (`${runId}@codiq.test`) with one listed store selling one product. */
export async function merchantWithListedStore(prisma, registerMerchantDirect, input) {
  const { runId, phone, password } = input;
  const email = `${runId}@codiq.test`;
  const registered = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone,
    email,
    password,
  });
  if (registered.status !== 201) throw new Error(JSON.stringify(registered.payload));
  const listed = await seedListedStore(prisma, {
    merchantId: registered.payload.account.id,
    testId: runId,
    label: "a",
  });
  return { email, ...listed };
}
