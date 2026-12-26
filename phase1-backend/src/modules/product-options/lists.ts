/**
 * ق-531 — the sizes and colours a merchant writes once and adds to any new product. Adding a list
 * copies it into the product, so changing or deleting it later touches no product made before.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import type { OptionList } from "../../http/schemas/product-options.schema.js";

/** Chips above a form, never a growing table. */
const LISTS_MAX = 30;
const SELECT = { id: true, name: true, sizes: true, colours: true } as const;

export async function listOptionLists(storeId: string) {
  const db = await dbForStore(storeId);
  return db.storeOptionList.findMany({
    where: { storeId },
    select: SELECT,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: LISTS_MAX,
  });
}

export async function saveOptionList(storeId: string, { name, sizes, colours }: OptionList) {
  const db = await dbForStoreWrite(storeId);
  const others = await db.storeOptionList.count({ where: { storeId, NOT: { name } } });
  if (others >= LISTS_MAX)
    throw new HttpError(
      409,
      "OPTION_LISTS_FULL",
      `لمتجرك ${LISTS_MAX} قائمة، وهو الحد. احذف واحدة.`
    );
  return db.storeOptionList.upsert({
    where: { storeId_name: { storeId, name } },
    create: { storeId, name, sizes, colours },
    update: { sizes, colours },
    select: SELECT,
  });
}

export async function deleteOptionList(storeId: string, id: string) {
  const db = await dbForStoreWrite(storeId);
  const gone = await db.storeOptionList.deleteMany({ where: { id, storeId } });
  if (!gone.count) throw new HttpError(404, "RESOURCE_NOT_FOUND", "القائمة غير موجودة.");
}
