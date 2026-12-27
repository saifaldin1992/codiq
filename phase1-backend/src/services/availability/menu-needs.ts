/**
 * What the merchant's menu asks before it lists two of its sections (ق-407, ق-486): the till is
 * for the store that paired a device, and the shared market is shown to merchants with the
 * platform's ninth verified store (ق-393), so that they join it.
 */
import { prisma } from "../../db/prisma.js";
import { dbForStore } from "../../db/tenant-router.js";
import { marketWasOpened, STORES_TO_OPEN } from "../market-door.js";

export async function storeMenuNeeds(storeId: string) {
  const store = await dbForStore(storeId);
  const [device, verified, opened] = await Promise.all([
    store.posDevice.findFirst({ where: { storeId, revokedAt: null }, select: { id: true } }),
    prisma.store.count({ where: { status: "active", identityVerifiedAt: { not: null } } }),
    marketWasOpened(),
  ]);
  return { till: device !== null, market: opened || verified >= STORES_TO_OPEN };
}
