/**
 * Ideas study س-5 — «حجزه 37 · بقي 13». A pre-order product carries a cap (`preorder_cap`): how
 * many units OPEN orders may hold at once. ق-541: none is saved without one. Booked = units on
 * the product's lines in orders that are still open (new → out_for_delivery); a cancelled,
 * rejected, returned or completed order holds nothing, so a cancellation frees its units and a
 * delivered batch makes room for the next.
 *
 * The cap is enforced in the one checkout the storefront and the market both use, under the
 * product row lock that checkout already takes, so two shoppers cannot both take the last unit.
 * A manual order (ج-1) is held to it too (ق-319), unless the merchant overrides it on purpose.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { dbForStore } from "../db/tenant-router.js";
import { refusedLine } from "./storefront/refused-line.js";

/** An order still on its way to its buyer. */
export const OPEN_STATUSES = ["new", "processing", "preparation", "out_for_delivery"];

type Db = Pick<Prisma.TransactionClient, "orderItem" | "product">;

/** Units held by open orders, per product id (a product with none is absent). */
async function preorderBooked(db: Db, storeId: string, productIds: string[]) {
  if (productIds.length === 0) return new Map<string, number>();
  const rows = await db.orderItem.groupBy({
    by: ["productId"],
    where: {
      productId: { in: productIds },
      order: { storeId, status: { in: OPEN_STATUSES } },
    },
    _sum: { quantity: true },
  });
  return new Map(rows.map((row) => [row.productId as string, row._sum.quantity ?? 0]));
}

/** What the shopper is shown for a capped pre-order; null when the product has no cap. */
export async function preorderRoomOf(storeId: string, productId: string, cap: number | null) {
  if (cap === null) return null;
  const db = await dbForStore(storeId);
  const booked = (await preorderBooked(db, storeId, [productId])).get(productId) ?? 0;
  return { cap, booked, left: Math.max(0, cap - booked) };
}

/** ق-541: booking has an end. One saved before the rule is asked for it at its next save. */
export function assertPreorderCapped(isPreorder: boolean, cap: number | null | undefined) {
  if (isPreorder && !cap)
    throw new HttpError(
      422,
      "PREORDER_CAP_REQUIRED",
      "اكتب سقف الحجز: كم قطعة تقبل قبل أن يتوقّف الحجز."
    );
}

type CheckoutLine = { id: string; variantId: string; quantity: number };
type LockedVariant = {
  productId: string;
  productName: string;
  name: string;
  isDefault: boolean;
  isPreorder: boolean;
};

/**
 * Refuses a checkout that would take a capped pre-order past its cap, naming every such line with
 * what is left — the same line shape as the stock refusal, so every checkout screen reads it.
 */
export async function assertPreorderRoom(
  tx: Db,
  storeId: string,
  lines: CheckoutLine[],
  variantById: Map<string, LockedVariant>
) {
  const wanted = new Map<string, number>();
  for (const line of lines) {
    const variant = variantById.get(line.variantId);
    if (!variant?.isPreorder) continue;
    wanted.set(variant.productId, (wanted.get(variant.productId) ?? 0) + line.quantity);
  }
  if (wanted.size === 0) return;
  const capped = await tx.product.findMany({
    where: {
      storeId,
      id: { in: Array.from(wanted.keys()) },
      preorderCap: { not: null },
      deletedAt: null,
    },
    select: { id: true, preorderCap: true },
  });
  if (capped.length === 0) return;
  const booked = await preorderBooked(
    tx,
    storeId,
    capped.map((product) => product.id)
  );
  const leftOf = new Map(
    capped.map((product) => [
      product.id,
      Math.max(0, (product.preorderCap as number) - (booked.get(product.id) ?? 0)),
    ])
  );
  const over = lines.flatMap((line) => {
    const variant = variantById.get(line.variantId)!;
    const left = leftOf.get(variant.productId);
    if (left === undefined || (wanted.get(variant.productId) ?? 0) <= left) return [];
    return [refusedLine(line, variant, "insufficient_stock", left)];
  });
  if (over.length) {
    throw new HttpError(
      422,
      "PREORDER_CAP_REACHED",
      "اكتمل الحجز المسبق لمنتج أو أكثر في سلتك أو لم يبقَ منه ما طلبت. راجع السلة.",
      { lines: over }
    );
  }
}
