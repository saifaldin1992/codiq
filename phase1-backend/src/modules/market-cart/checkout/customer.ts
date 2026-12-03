/**
 * Market checkout — customer. Split verbatim from checkout.service.ts (review batch 2, ت-١٢);
 * checkout.service.ts re-exports what it always exported.
 */
import { Prisma } from "@prisma/client";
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
 * The store's own customer row for a market shopper: found, claimed or made.
 *
 * The shopper's phone is PROVEN (OTP at the market door). A store's row with the same phone
 * usually is NOT: storefront registration and guest checkout take the number as typed. Claiming
 * such a row would hand the shopper's market orders (address, phone, what he bought) to whoever
 * typed his number into that store first, and let that person sign in and read them. So:
 *
 *   · a row already linked to this shopper is his;
 *   · a row with the same phone that the platform VERIFIED (a market row whose shopper link was
 *     cleared) is claimed;
 *   · a row the merchant switched off refuses, whatever kind it is: the merchant's block on a
 *     number holds in the market too;
 *   · any other row with that phone (a storefront account, a guest shadow row, a customer the
 *     merchant added by hand) is left as it is, and the shopper gets his OWN row beside it. That
 *     row records the phone for the merchant to read but does not take `phone_normalized`, the
 *     store's unique key: the unproven row keeps it, and neither can reach the other.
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
  const samePhone = await prisma.customer.findFirst({
    where: { storeId, phoneNormalized: shopper.phoneNormalized },
    select: { id: true, isActive: true, shopperId: true, phoneVerifiedAt: true },
  });
  if (samePhone && !samePhone.isActive) throw customerDisabled();
  if (samePhone && samePhone.shopperId === null && samePhone.phoneVerifiedAt !== null) {
    const claimed = await prisma.customer.updateMany({
      where: { id: samePhone.id, shopperId: null },
      data: { shopperId: shopper.id },
    });
    if (claimed.count === 1) return samePhone.id;
  }
  const createRow = (ownsPhone: boolean) =>
    prisma.customer.create({
      data: {
        storeId,
        shopperId: shopper.id,
        fullName: shopper.fullName ?? nameFallback,
        phone: shopper.phoneNormalized,
        // The phone stays the store's key only where nobody holds it yet.
        phoneNormalized: ownsPhone ? shopper.phoneNormalized : null,
        phoneVerifiedAt: new Date(),
      },
      select: { id: true },
    });
  try {
    return (await createRow(samePhone === null)).id;
  } catch (error) {
    // Two first orders at once: the other request created the row; use it.
    const raced = await prisma.customer.findFirst({
      where: { storeId, shopperId: shopper.id },
      select: { id: true },
    });
    if (raced) return raced.id;
    // Someone else took the free phone key meanwhile: a row without it, not a failed checkout.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      return (await createRow(false)).id;
    throw error;
  }
}

const customerDisabled = () =>
  new HttpError(403, "CUSTOMER_DISABLED", "لا يمكنك الطلب من هذا المتجر حالياً. تواصل مع المتجر.");
