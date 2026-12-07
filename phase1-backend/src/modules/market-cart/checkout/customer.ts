/**
 * Market checkout — customer. Split verbatim from checkout.service.ts (review batch 2, ت-١٢);
 * checkout.service.ts re-exports what it always exported.
 */
import { prisma } from "../../../db/prisma.js";
import { HttpError } from "../../../auth/auth.errors.js";

export type ShopperRef = { id: string; phoneNormalized: string; fullName: string | null };

export async function shopperAddress(shopperId: string, addressId: string) {
  const address = await prisma.shopperAddress.findFirst({
    where: { id: addressId, shopperId },
    include: { district: { select: { nameAr: true } } },
  });
  if (!address) throw new HttpError(404, "ADDRESS_NOT_FOUND", "العنوان غير موجود.");
  return address;
}

/**
 * The store's own customer row for a market shopper: found, or made.
 *
 * Owner's decision 2026-12-07: the market phone is no longer proven (phone + password, no code),
 * so a store's row is NEVER claimed by phone. Claiming would hand the shopper's orders to whoever
 * typed that number first — or hand a stranger who typed this number the store's history. So:
 *
 *   · a row already linked to this shopper is his;
 *   · a row with the same phone that the merchant switched off refuses: the merchant's block on a
 *     number holds in the market too;
 *   · otherwise the shopper gets his OWN row. It records the phone for the merchant to read but
 *     takes neither `phone_normalized` (the store's key, for whoever proves the number there) nor
 *     `phone_verified_at`.
 */
export async function customerForShopper(
  storeId: string,
  shopper: ShopperRef,
  nameFallback: string
) {
  const linked = await prisma.customer.findFirst({
    where: { storeId, shopperId: shopper.id },
    select: { id: true, isActive: true },
  });
  if (linked?.isActive === false) throw customerDisabled();
  if (linked) return linked.id;
  const blocked = await prisma.customer.findFirst({
    where: { storeId, phoneNormalized: shopper.phoneNormalized, isActive: false },
    select: { id: true },
  });
  if (blocked) throw customerDisabled();
  try {
    const row = await prisma.customer.create({
      data: {
        storeId,
        shopperId: shopper.id,
        fullName: shopper.fullName ?? nameFallback,
        phone: shopper.phoneNormalized,
        phoneNormalized: null,
        phoneVerifiedAt: null,
      },
      select: { id: true },
    });
    return row.id;
  } catch (error) {
    // Two first orders at once: the other request created the row; use it.
    const raced = await prisma.customer.findFirst({
      where: { storeId, shopperId: shopper.id },
      select: { id: true },
    });
    if (raced) return raced.id;
    throw error;
  }
}

const customerDisabled = () =>
  new HttpError(403, "CUSTOMER_DISABLED", "لا يمكنك الطلب من هذا المتجر حالياً. تواصل مع المتجر.");
