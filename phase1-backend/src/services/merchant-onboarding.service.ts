/**
 * PG-8 (ق-76) — the new merchant's first path.
 *
 * SIX STEPS (the sixth, «شارك رابط متجرك», is ع-8), AND FOUR ARE READ FROM REALITY.
 * «أضف أول منتج» is complete because shoppers were shown a product (ق-500), not because a
 * flag says so. That is the acceptance criterion, and the reason behind it is worth keeping
 * visible: a manual flag drifts the first time a merchant deletes the very product it claims
 * he added, and then the path lies to him about his own store.
 *
 * ⚠️ THE FOURTH STEP CREATES NOTHING.
 *
 * The plan calls it «طلب تجريبي», and its own criterion warns that such an order
 * must never reach the ledger or the analytics — «وإلا لوّث أرقام التاجر من يومه
 * الأول». Honouring that with a real row would mean excluding it at eleven
 * aggregate sites across five services today, and at every aggregate anyone
 * writes afterwards. The first one missed silently corrupts a merchant's own
 * numbers, and he would have no way to know.
 *
 * So the step RENDERS what an arriving order looks like, built from his own
 * product, and stores only the fact that he looked. He learns the same thing —
 * what happens when a customer buys — and the constraint holds by construction
 * instead of by everyone remembering forever.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { dbForStore } from "../db/tenant-router.js";
import { giveStartGift } from "./message-credit/start-gift.js";
import { LIVE } from "./soft-delete/constants.js";
import type { MerchantOnboarding, OnboardingStep } from "../../../shared/merchant/onboarding.js";

/** The example comes from the capital; from the first the store delivers to, if not there. */
const EXAMPLE_GOVERNORATE = "Baghdad";

/**
 * ق-476 — a store delivers from its first day, at suggested prices; the step is his review of
 * them, done once none is a suggestion any more and something is still switched on.
 */
async function deliveryState(storeId: string) {
  const db = await dbForStore(storeId);
  const enabled = (where: Prisma.DeliveryRateWhereInput) =>
    db.deliveryRate.findFirst({
      where: { storeId, isEnabled: true, ...where },
      orderBy: { governorate: "asc" },
      select: { governorate: true, amountIqd: true },
    });
  const [capital, first, suggested] = await Promise.all([
    enabled({ governorate: EXAMPLE_GOVERNORATE }),
    enabled({}),
    db.deliveryRate.findFirst({ where: { storeId, isSuggested: true }, select: { id: true } }),
  ]);
  const example = capital ?? first;
  return { reviewed: Boolean(example) && !suggested, example };
}

/** ق-500 — the product the path speaks of: one shoppers were shown, else the first he saved. */
async function firstProduct(storeId: string) {
  const db = await dbForStore(storeId);
  const read = (where: Prisma.ProductWhereInput) =>
    db.product.findFirst({
      where: { storeId, ...LIVE, ...where },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        priceIqd: true,
        images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }], take: 1, select: { id: true } },
      },
    });
  // Shown once is enough: a product hidden for a day does not open the step again.
  const shown = await read({ OR: [{ isActive: true }, { publishedAt: { not: null } }] });
  if (shown) return { product: shown, isShown: true };
  return { product: await read({}), isShown: false };
}

function exampleOrder(
  { product }: Awaited<ReturnType<typeof firstProduct>>,
  { example }: Awaited<ReturnType<typeof deliveryState>>
): MerchantOnboarding["preview"] {
  if (!product) return null; // nothing of his to show yet
  const deliveryFeeIqd = example?.amountIqd ?? 0;
  return {
    productId: product.id,
    productName: product.name,
    pictureId: product.images[0]?.id ?? null,
    unitPriceIqd: product.priceIqd,
    quantity: 1,
    governorate: example?.governorate ?? null,
    deliveryFeeIqd,
    totalIqd: product.priceIqd + deliveryFeeIqd,
  };
}

export async function merchantOnboarding(
  storeSlug: string,
  storeId: string
): Promise<MerchantOnboarding> {
  const base = `/merchant/stores/${encodeURIComponent(storeSlug)}/dashboard`;
  const [store, first, image, delivery] = await Promise.all([
    prisma.store.findUniqueOrThrow({
      where: { id: storeId },
      select: {
        merchantId: true,
        isActive: true,
        onboardingPreviewSeenAt: true,
        onboardingDismissedAt: true,
        onboardingSharedAt: true,
      },
    }),
    firstProduct(storeId),
    prisma.productImage.findFirst({ where: { storeId }, select: { id: true } }),
    deliveryState(storeId),
  ]);

  const steps: OnboardingStep[] = [
    {
      key: "first_product",
      done: first.isShown,
      href: `${base}/products${first.product ? "" : "/add"}`,
    },
    { key: "product_image", done: Boolean(image), href: `${base}/products` },
    { key: "delivery_enabled", done: delivery.reviewed, href: `${base}/settings/shipping` },
    { key: "order_preview", done: Boolean(store.onboardingPreviewSeenAt), href: null },
    { key: "store_published", done: store.isActive, href: `${base}/settings/store` },
    // ع-8 — a published store nobody has heard of sells nothing. Recorded, like the
    // preview, because a share leaves no other trace; stores that had finished the
    // five earlier steps were backfilled by the migration so the card stays gone.
    { key: "store_shared", done: Boolean(store.onboardingSharedAt), href: null },
  ];
  const completedCount = steps.filter((step) => step.done).length;
  const finished = completedCount === steps.length;
  // «يختفي نهائياً عند اكتماله»: remembered, so an only product deleted months later does not
  // bring a welcome mat back.
  if (finished && !store.onboardingDismissedAt) await dismissOnboarding(storeId);
  // ق-540: the path is his whether or not he kept its card on the screen.
  if (finished) await giveStartGift(store.merchantId, storeId);

  return {
    visible: !store.onboardingDismissedAt && !finished,
    completedCount,
    totalCount: steps.length,
    steps,
    draft:
      first.product && !first.isShown ? { id: first.product.id, name: first.product.name } : null,
    preview: exampleOrder(first, delivery),
  };
}

/**
 * He opened the example order. The only step whose state is not derivable, so it is marked by
 * the opening alone: before his first product there is no example to have opened (ق-500).
 */
export async function markOnboardingPreviewSeen(storeId: string, now = new Date()): Promise<void> {
  if (!(await firstProduct(storeId)).product) return;
  await prisma.store.updateMany({
    where: { id: storeId, onboardingPreviewSeenAt: null },
    data: { onboardingPreviewSeenAt: now },
  });
}

/** He shared the store's link (the share sheet, or the copied link). Kept at the first time. */
export async function markOnboardingShared(storeId: string, now = new Date()): Promise<void> {
  await prisma.store.updateMany({
    where: { id: storeId, onboardingSharedAt: null },
    data: { onboardingSharedAt: now },
  });
}

/**
 * Skipped, or finished. Either way the path is over for good — the criterion
 * says it must never block the dashboard, and a path that returns is a block
 * spread over time.
 */
export async function dismissOnboarding(storeId: string, now = new Date()): Promise<void> {
  await prisma.store.updateMany({
    where: { id: storeId, onboardingDismissedAt: null },
    data: { onboardingDismissedAt: now },
  });
}
