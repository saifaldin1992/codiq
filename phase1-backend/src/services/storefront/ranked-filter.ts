/**
 * Review 3, ٣٧ — the storefront ranking, reduced to what the page may show, BEFORE it is sliced.
 * A page cut first and filtered after came back short, with no cursor, and later matches were lost.
 */
import { dbForStore } from "../../db/tenant-router.js";
import { LIVE } from "../soft-delete/constants.js";

/**
 * `size` ids from `offset` of `rankedIds`, in rank order, counting only the active products in the
 * chosen categories. No ranking (the plain catalog) is no page here.
 */
export async function rankedPage(
  storeId: string,
  rankedIds: string[] | undefined,
  categoryIds: string[] | undefined,
  offset: number,
  size: number
) {
  if (!rankedIds) return undefined;
  const rows = await (
    await dbForStore(storeId)
  ).product.findMany({
    where: {
      storeId,
      isActive: true,
      ...LIVE,
      id: { in: rankedIds },
      ...(categoryIds ? { categoryId: { in: categoryIds } } : {}),
    },
    select: { id: true },
  });
  const kept = new Set(rows.map((row) => row.id));
  return rankedIds.filter((id) => kept.has(id)).slice(offset, offset + size);
}
