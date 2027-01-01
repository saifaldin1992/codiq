/**
 * ق-420 — the worker's part: finish what an erasure still owes, then read every «this account was
 * deleted» note against the database. After a restore from an older copy the account is back, with
 * its name; here it is deleted again, before anyone asks. It runs in its turn, and whenever the
 * worker starts, which is what a restore ends with (notifications/worker-entry.ts).
 */
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { logger } from "../../logging/logger.js";
import { erasureNotes, type ErasureNote } from "../../services/storage/erasure-notes.js";
import { eraseShopper, eraseStoreCustomer } from "./erase.js";
import { settleOwedErasures } from "./owed.js";

export const ERASURE_REPLAY_INTERVAL_MS = 6 * 60 * 60 * 1000;

/** Of these notes, the accounts that are here and not deleted. */
async function backAgain(notes: ErasureNote[]) {
  const ids = (kind: ErasureNote["kind"]) =>
    notes.filter((note) => note.kind === kind).map((note) => note.id);
  const db = dbForPlatformDesk();
  const live = (of: string[]) => ({ where: { id: { in: of }, erasedAt: null } });
  return {
    shoppers: await db.shopper.findMany({ ...live(ids("shopper")), select: { id: true } }),
    customers: await db.customer.findMany({
      ...live(ids("customer")),
      select: { id: true, storeId: true },
    }),
  };
}

export async function erasureJob() {
  const settled = await settleOwedErasures();
  let erasedAgain = 0;
  for await (const notes of erasureNotes()) {
    const { shoppers, customers } = await backAgain(notes);
    for (const { id } of shoppers) if (await eraseShopper(id, { again: true })) erasedAgain += 1;
    for (const { id, storeId } of customers)
      if (await eraseStoreCustomer(storeId, id, { again: true })) erasedAgain += 1;
  }
  if (erasedAgain) logger.warn("erasure.replayed", { accounts: erasedAgain });
  return { settled, erasedAgain };
}
