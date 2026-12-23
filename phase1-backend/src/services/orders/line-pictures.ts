/** The picture beside a line of an order — on its page (ق-481) and on the invoice (ج-8). */
import { dbForStore } from "../../db/tenant-router.js";

type Line = { productId?: string | null };

/** The first picture of each product these lines name; a line without a product names none. */
export async function firstPictures(storeId: string, lines: Line[]) {
  const first = new Map<string, string>();
  const ids = lines.flatMap((line) => (line.productId ? [line.productId] : []));
  if (!ids.length) return first;
  const db = await dbForStore(storeId);
  const images = await db.productImage.findMany({
    where: { storeId, productId: { in: Array.from(new Set(ids)) } },
    select: { id: true, productId: true },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
  for (const image of images) if (!first.has(image.productId)) first.set(image.productId, image.id);
  return first;
}

export const withPicture = <T extends Line>(pictures: Map<string, string>, line: T) => ({
  ...line,
  imageId: line.productId ? (pictures.get(line.productId) ?? null) : null,
});
