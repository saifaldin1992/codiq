/**
 * ق-520 — the product of a scanned code: the whole code, of any option the store sells, folded as
 * the till folds it. The till asks only for a code it does not hold.
 */
import { dbForStore } from "../../db/tenant-router.js";
import { AT_TILL } from "../../services/digital-codes.js";
import { withPriceCuts } from "../../services/price-cuts.js";
import { LIVE } from "../../services/soft-delete/constants.js";

const VARIANT = {
  id: true,
  name: true,
  sku: true,
  priceIqd: true,
  stockQuantity: true,
  isActive: true,
  isDefault: true,
} as const;

export async function productsOfCode(storeId: string, code: string) {
  const db = await dbForStore(storeId);
  const found = await db.$queryRaw<{ id: string }[]>`
    SELECT v.id FROM product_variants v
     WHERE v.store_id = ${storeId}::uuid AND v.deleted_at IS NULL
       AND codiq_ar_normalize_v2(v.sku) = codiq_ar_normalize_v2(${code}) LIMIT 5`;
  if (!found.length) return [];
  const variants = { where: { id: { in: found.map((row) => row.id) } }, select: VARIANT };
  const products = await db.product.findMany({
    where: { storeId, ...LIVE, ...AT_TILL, variants: { some: variants.where } },
    select: { id: true, sku: true, name: true, isActive: true, variants },
  });
  return withPriceCuts(db, products);
}
