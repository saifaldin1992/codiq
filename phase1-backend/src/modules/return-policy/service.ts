import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { RETURN_REVERSAL_WINDOW_DAYS } from "../../services/finance/ledger.js";

export async function returnPolicy(storeId: string) {
  const db = await dbForStore(storeId);
  const store = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { returnWindowDays: true },
  });
  return { windowDays: store.returnWindowDays, maxWindowDays: RETURN_REVERSAL_WINDOW_DAYS };
}

export async function setReturnPolicy(storeId: string, input: { windowDays: number }) {
  const db = await dbForStoreWrite(storeId);
  await db.store.update({ where: { id: storeId }, data: { returnWindowDays: input.windowDays } });
  return returnPolicy(storeId);
}
