/** ق-524 — «توصيل مجاني فوق مبلغ»: the amount a merchant keeps on his store. */
import { dbForStore, dbForStoreWrite } from "../db/tenant-router.js";

export async function freeDeliveryFrom(storeId: string) {
  const db = await dbForStore(storeId);
  const { freeDeliveryFromIqd } = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { freeDeliveryFromIqd: true },
  });
  return freeDeliveryFromIqd;
}

export async function setFreeDeliveryFrom(storeId: string, fromIqd: number | null) {
  const db = await dbForStoreWrite(storeId);
  await db.store.update({ where: { id: storeId }, data: { freeDeliveryFromIqd: fromIqd } });
  return fromIqd;
}
