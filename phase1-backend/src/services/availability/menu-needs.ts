/**
 * What the merchant's menu asks before it lists two of its sections (ق-407, ق-486): the till is
 * for the store that paired a device, and the shared market opens with its ninth verified store
 * (ق-393).
 */
import { prisma } from "../../db/prisma.js";
import { dbForStore } from "../../db/tenant-router.js";

const MARKET_OPENS_AT = 9;

export async function storeMenuNeeds(storeId: string) {
  const store = await dbForStore(storeId);
  const [device, verified] = await Promise.all([
    store.posDevice.findFirst({ where: { storeId, revokedAt: null }, select: { id: true } }),
    prisma.store.count({ where: { status: "active", identityVerifiedAt: { not: null } } }),
  ]);
  return { till: device !== null, market: verified >= MARKET_OPENS_AT };
}
