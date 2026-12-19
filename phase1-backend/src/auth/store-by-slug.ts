/**
 * The store a store-surface request names, with the merchant's live state every guard must
 * read: shared by the session guards (staff-permissions.ts) and the API-key guard (ق-323).
 */
import { prisma } from "../db/prisma.js";
import { HttpError } from "./auth.errors.js";

export async function resolveStoreBySlug(storeSlug: string) {
  // ق-192: `merchant.isActive` is selected because the guards below must refuse
  // a disabled merchant. It was not, and that is the whole defect — see the
  // comment on the merchant branch of `resolveStoreActor`.
  // ق-218 rides the SAME select rather than a second query: the guard already
  // reads the merchant row's live state on every store request.
  const store = await prisma.store.findUnique({
    where: { slug: storeSlug },
    select: {
      id: true,
      slug: true,
      merchantId: true,
      isActive: true,
      merchant: { select: { isActive: true, passwordSetByProvisionerAt: true } },
    },
  });
  if (!store) throw new HttpError(404, "STORE_NOT_FOUND", "المتجر غير موجود.");
  return store;
}
