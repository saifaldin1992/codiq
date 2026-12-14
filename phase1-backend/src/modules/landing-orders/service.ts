/**
 * Ideas study م-1 — the order a shopper places from a product page an ad opened.
 *
 * THE OWNER'S RULE FOR THE CART. A SIGNED-IN shopper's product goes into the cart he already
 * has: the page calls the ordinary «أضف إلى السلة» and sends him to checkout — nothing here.
 * A GUEST's order holds this product ALONE. Whatever he browsed into his cookie cart stays
 * there untouched, and the cart of his shadow customer row — which may still hold the lines of
 * an earlier refused checkout — is set to exactly this one line before the ordinary checkout
 * runs. Set, not added to: a second tap must not turn one unit into two.
 *
 * Cash on delivery only, for now (the owner's decision): the form asks nothing about payment.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import { withSerializableRetry } from "../../db/serializable-retry.js";
import { checkout, priorSucceededCheckout } from "../../services/storefront.service.js";
import { livePriceOf } from "../../services/live-price.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import type { guestCustomerFor } from "../../services/guest-checkout.service.js";
import { landingOn } from "../../services/landing/rules.js";
import type { LandingOrderInput } from "./schema.js";

type GuestCustomer = Awaited<ReturnType<typeof guestCustomerFor>>["customer"];

/** The variant, live and on sale here, of a product the template is on for. */
export async function landingVariant(storeId: string, variantId: string) {
  const variant = await (
    await dbForStore(storeId)
  ).productVariant.findFirst({
    where: { id: variantId, storeId, isActive: true, ...LIVE, product: { isActive: true } },
    select: {
      id: true,
      productId: true,
      priceIqd: true,
      product: {
        select: { landingEnabled: true, store: { select: { productLandingMode: true } } },
      },
    },
  });
  if (!variant) throw new HttpError(404, "RESOURCE_NOT_FOUND", "المنتج غير موجود في هذا المتجر.");
  if (!landingOn(variant.product.store.productLandingMode, variant.product.landingEnabled))
    throw new HttpError(422, "LANDING_NOT_ENABLED", "هذا المنتج لا يُطلب من صفحة الإعلان.");
  return variant;
}

type LandingVariant = Awaited<ReturnType<typeof landingVariant>>;

/** The shadow row's active cart becomes exactly this line; returns the version checkout guards. */
async function onlyThisLine(
  storeId: string,
  customerId: string,
  variant: LandingVariant,
  quantity: number
): Promise<number> {
  return withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const where = { storeId, customerId, ownerKind: "customer", status: "active" };
        const cart =
          (await tx.shoppingCart.findFirst({ where, select: { id: true } })) ??
          (await tx.shoppingCart.create({
            data: { storeId, customerId, ownerKind: "customer" },
            select: { id: true },
          }));
        await tx.cartItem.deleteMany({
          where: { cartId: cart.id, variantId: { not: variant.id } },
        });
        const priceSnapshotIqd = await livePriceOf(tx, variant.id, variant.priceIqd);
        await tx.cartItem.upsert({
          where: { cartId_variantId: { cartId: cart.id, variantId: variant.id } },
          create: {
            cartId: cart.id,
            storeId,
            productId: variant.productId,
            variantId: variant.id,
            quantity,
            priceSnapshotIqd,
          },
          update: { quantity, priceSnapshotIqd },
        });
        const updated = await tx.shoppingCart.update({
          where: { id: cart.id },
          data: { version: { increment: 1 }, lastActivityAt: new Date() },
          select: { version: true },
        });
        return updated.version;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );
}

/** A refused order leaves nothing behind: the line was this order's and nobody else's. */
async function emptyShadowCart(storeId: string, customerId: string) {
  await (
    await dbForStoreWrite(storeId)
  ).cartItem.deleteMany({
    where: { cart: { storeId, customerId, ownerKind: "customer", status: "active" } },
  });
}

export async function placeLandingOrder(
  storeId: string,
  customer: GuestCustomer,
  variant: LandingVariant,
  input: LandingOrderInput & { idempotencyKey: unknown }
) {
  // Before the cart is touched: setting the line bumps the version the fingerprint was made with.
  const prior = await priorSucceededCheckout(storeId, customer.id, input.idempotencyKey);
  if (prior) return { replayed: true as const, order: prior };
  const cartVersion = await onlyThisLine(storeId, customer.id, variant, input.quantity);
  try {
    return await checkout(storeId, customer.id, {
      idempotencyKey: input.idempotencyKey,
      cartVersion,
      address: {
        recipientName: customer.fullName,
        phoneContact: input.phone,
        governorate: input.governorate,
        city: input.city,
        fullAddress: input.fullAddress,
      },
      paymentMethodCode: "cod",
      couponCode: undefined,
      note: input.note,
      loyaltyPoints: undefined,
    });
  } catch (error) {
    await emptyShadowCart(storeId, customer.id);
    // Two taps at once: the other one placed this very order — answer with it.
    const placed = await priorSucceededCheckout(storeId, customer.id, input.idempotencyKey);
    if (placed) return { replayed: true as const, order: placed };
    throw error;
  }
}
