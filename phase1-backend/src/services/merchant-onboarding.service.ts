/**
 * PG-8 (ق-76) — the new merchant's first path.
 *
 * SIX STEPS (the sixth, «شارك رابط متجرك», is ع-8), AND FOUR ARE READ FROM REALITY.
 * «أضف أول منتج» is complete
 * because a product exists, not because a flag says so. That is the acceptance
 * criterion, and the reason behind it is worth keeping visible: a manual flag
 * drifts the first time a merchant deletes the very product it claims he added,
 * and then the path lies to him about his own store.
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
import { prisma } from "../db/prisma.js";
import { dbForStore } from "../db/tenant-router.js";

type OnboardingStepKey =
  | "first_product"
  | "product_image"
  | "delivery_enabled"
  | "order_preview"
  | "store_published"
  | "store_shared";

interface OnboardingStep {
  key: OnboardingStepKey;
  done: boolean;
  /** Where the merchant goes to finish it. */
  href: string | null;
}

interface MerchantOnboarding {
  visible: boolean;
  completedCount: number;
  totalCount: number;
  steps: OnboardingStep[];
  /** A live example built from HIS product — never inserted anywhere. */
  preview: {
    productName: string;
    unitPriceIqd: number;
    quantity: number;
    deliveryFeeIqd: number;
    totalIqd: number;
  } | null;
}

/**
 * ق-476 — a store delivers from its first day, at suggested prices; the step is his review of
 * them, done once none is a suggestion any more and something is still switched on.
 */
async function deliveryState(storeId: string) {
  const db = await dbForStore(storeId);
  const [enabled, suggested] = await Promise.all([
    db.deliveryRate.findFirst({
      where: { storeId, isEnabled: true },
      select: { amountIqd: true },
    }),
    db.deliveryRate.findFirst({ where: { storeId, isSuggested: true }, select: { id: true } }),
  ]);
  return { reviewed: Boolean(enabled) && !suggested, deliveryFeeIqd: enabled?.amountIqd ?? 0 };
}

export async function merchantOnboarding(
  storeSlug: string,
  storeId: string
): Promise<MerchantOnboarding> {
  const base = `/merchant/stores/${encodeURIComponent(storeSlug)}/dashboard`;
  const [store, product, image, delivery] = await Promise.all([
    prisma.store.findUniqueOrThrow({
      where: { id: storeId },
      select: {
        isActive: true,
        onboardingPreviewSeenAt: true,
        onboardingDismissedAt: true,
        onboardingSharedAt: true,
      },
    }),
    prisma.product.findFirst({
      where: { storeId, deletedAt: null },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { name: true, priceIqd: true },
    }),
    prisma.productImage.findFirst({ where: { storeId }, select: { id: true } }),
    deliveryState(storeId),
  ]);

  const steps: OnboardingStep[] = [
    { key: "first_product", done: Boolean(product), href: `${base}/products` },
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

  // The preview is only meaningful once he has a product to see in it.
  const unitPriceIqd = product?.priceIqd ?? 0;
  const { deliveryFeeIqd } = delivery;

  return {
    // Hidden once dismissed, and once finished — «يختفي نهائياً عند اكتماله».
    // Deleting his only product months later must not bring a welcome mat back.
    visible: !store.onboardingDismissedAt && completedCount < steps.length,
    completedCount,
    totalCount: steps.length,
    steps,
    preview: product
      ? {
          productName: product.name,
          unitPriceIqd,
          quantity: 1,
          deliveryFeeIqd,
          totalIqd: unitPriceIqd + deliveryFeeIqd,
        }
      : null,
  };
}

/** He looked at the example order. The only step whose state is not derivable. */
export async function markOnboardingPreviewSeen(storeId: string, now = new Date()): Promise<void> {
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
