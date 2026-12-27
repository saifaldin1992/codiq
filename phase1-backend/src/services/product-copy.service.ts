/**
 * MD-1: «نسخ منتج بنقرة» — one click makes a second product like the first. Split from
 * product-catalog.service (oversized) when ق-546 gave the copy how the product is sold too.
 */
import type { Prisma, Product } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { dbForStoreWrite } from "../db/tenant-router.js";
import { assertWithinPlanLimit } from "./entitlement.service.js";
import { productInclude, productPayload, scopedProduct } from "./product-catalog.service.js";
import { LIVE } from "./soft-delete/constants.js";

type Tx = Prisma.TransactionClient;
type Source = Awaited<ReturnType<typeof scopedProduct>>;

const SKU_MAX_LENGTH = 80;
const COPY_SUFFIX = "-COPY";
const COPY_SUFFIX_ATTEMPTS = 200;

/** `BASE-COPY`, `BASE-COPY-2`, … truncated so the result never exceeds the 80-char SKU budget. */
function copySkuCandidate(base: string, attempt: number) {
  const suffix = attempt === 1 ? COPY_SUFFIX : `${COPY_SUFFIX}-${attempt}`;
  const room = Math.max(1, SKU_MAX_LENGTH - suffix.length);
  return `${base.slice(0, room)}${suffix}`;
}

/**
 * Allocates the first free `-COPY…` SKU inside the transaction. Both tables are
 * probed through the caller's `tx`, so SKUs minted earlier in the SAME duplicate
 * (the product's own SKU and each preceding variant) are already visible and
 * can never be handed out twice.
 */
async function allocateCopySku(
  tx: Tx,
  storeId: string,
  base: string,
  table: "product" | "variant",
  exceptVariantId?: string
) {
  for (let attempt = 1; attempt <= COPY_SUFFIX_ATTEMPTS; attempt += 1) {
    const candidate = copySkuCandidate(base, attempt);
    // PG-2 LIVE on BOTH probes: without it a `-COPY` suffix stays reserved by a
    // duplicate the merchant already threw away.
    const taken =
      table === "product"
        ? await tx.product.findFirst({
            where: { storeId, sku: candidate, ...LIVE },
            select: { id: true },
          })
        : // `exceptVariantId` is the copy's own trigger-created default variant: it
          // already holds the product's `-COPY` SKU, so counting it as "taken" would
          // needlessly push the default variant to `-COPY-2`.
          await tx.productVariant.findFirst({
            where: {
              storeId,
              sku: candidate,
              ...LIVE,
              ...(exceptVariantId ? { id: { not: exceptVariantId } } : {}),
            },
            select: { id: true },
          });
    if (!taken) return candidate;
  }
  throw new HttpError(
    409,
    "DUPLICATE_SKU_EXHAUSTED",
    "تعذر وضع رمز جديد للنسخة — عدّل رمز المنتج الأصلي ثم أعِد المحاولة."
  );
}

/**
 * ق-546: what the copy says about itself and how it is sold: its brand, its place in the market,
 * the price before a discount, a pre-order and its cap, the most one order takes, what it hands
 * over. A sale with a date, a pin and the search engine's texts are that one product's own.
 */
const copiedFields = (product: Product) => ({
  description: product.description,
  priceIqd: product.priceIqd,
  lowStockThreshold: product.lowStockThreshold,
  categoryId: product.categoryId,
  requiresPrescription: product.requiresPrescription,
  attributes: product.attributes as Prisma.InputJsonValue,
  specs: product.specs as Prisma.InputJsonValue,
  brandId: product.brandId,
  marketCategoryId: product.marketCategoryId,
  compareAtPriceIqd: product.compareAtPriceIqd,
  condition: product.condition,
  tags: product.tags,
  isPreorder: product.isPreorder,
  preorderReleaseOn: product.preorderReleaseOn,
  preorderShipsBy: product.preorderShipsBy,
  preorderCap: product.preorderCap,
  maxPerOrder: product.maxPerOrder,
  digitalKind: product.digitalKind,
  digitalContent: product.digitalContent,
  instalmentsEligible: product.instalmentsEligible,
  instalmentsCashPrice: product.instalmentsCashPrice,
});

/** The paid add-ons still offered (ق-543). */
async function copyAddons(tx: Tx, from: Source, productId: string) {
  const addons = await tx.productAddon.findMany({
    where: { productId: from.id, storeId: from.storeId, isActive: true },
    select: { storeId: true, name: true, priceIqd: true, sortOrder: true },
  });
  await tx.productAddon.createMany({ data: addons.map((addon) => ({ ...addon, productId })) });
}

/** Every option, at zero stock; the first one is the row the database made with the product. */
async function copyOptions(tx: Tx, from: Source, productId: string, defaultId: string) {
  // `variants` is ordered default-first, so the default variant claims its SKU before any
  // sibling can take the same candidate.
  for (const variant of from.variants) {
    const { isDefault } = variant;
    const own = isDefault ? defaultId : undefined;
    const data = {
      sku: await allocateCopySku(tx, from.storeId, variant.sku, "variant", own),
      name: variant.name,
      priceIqd: variant.priceIqd,
      stockQuantity: 0,
      lowStockThreshold: variant.lowStockThreshold,
      isActive: variant.isActive,
      position: variant.position,
      options: variant.options as Prisma.InputJsonValue,
      swatch: variant.swatch,
      quantityNote: variant.quantityNote,
    };
    if (isDefault) await tx.productVariant.update({ where: { id: defaultId }, data });
    else
      await tx.productVariant.create({
        data: { storeId: from.storeId, productId, isDefault: false, ...data },
      });
  }
}

/**
 * Duplicates a product with its category link and ALL its variants.
 * v1 rules (surfaced verbatim in the UI):
 *   - every copied variant starts at stock 0 (a duplicate owns no inventory),
 *   - images are NOT copied,
 *   - the product and each variant get a unique `-COPY…` SKU suffix so the
 *     UNIQUE(store_id, sku) constraints on products and product_variants can
 *     never collide,
 *   - the plan's `max_products` budget is charged for the new product INSIDE the
 *     transaction, so a refusal leaves zero partial writes.
 */
export async function duplicateProduct(storeId: string, productId: string) {
  const source = await scopedProduct(storeId, productId);
  const db = await dbForStoreWrite(storeId);
  return db.$transaction(async (tx) => {
    const store = await tx.store.findUnique({
      where: { id: storeId },
      select: { merchantId: true },
    });
    if (!store) throw new HttpError(404, "STORE_NOT_FOUND", "المتجر غير موجود.");
    await assertWithinPlanLimit(tx, store.merchantId, "max_products", 1);
    // The products_create_default_variant trigger materializes the copy's
    // default variant from these columns; stockQuantity 0 keeps it empty, and
    // no inventory movement is recorded because nothing was stocked.
    //
    // The copy ALWAYS lands as a draft (`isActive: false`), never inheriting the
    // source's published flag. Copying an active product used to publish
    // «X (نسخة)» to the storefront instantly with zero stock — a shopper-visible,
    // unbuyable duplicate produced by a single click. Publishing is a deliberate
    // act, so it stays a second, explicit step.
    const created = await tx.product.create({
      data: {
        storeId,
        sku: await allocateCopySku(tx, storeId, source.sku, "product"),
        name: `${source.name} (نسخة)`.slice(0, 240),
        ...copiedFields(source),
        stockQuantity: 0,
        isActive: false,
      },
      include: productInclude,
    });
    const createdDefault = created.variants.find((variant) => variant.isDefault);
    if (!createdDefault)
      throw new HttpError(500, "PRODUCT_DUPLICATE_FAILED", "تعذر إنشاء نسخة المنتج.");
    await copyAddons(tx, source, created.id);
    await copyOptions(tx, source, created.id, createdDefault.id);
    return productPayload(
      await tx.product.findFirstOrThrow({
        where: { id: created.id, storeId, ...LIVE },
        include: productInclude,
      })
    );
  });
}
