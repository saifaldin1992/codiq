/**
 * The partner app — links. Split verbatim from partner.service.ts (review batch 2, ت-٩);
 * partner.service.ts re-exports what it always exported.
 */
import { createHash, randomBytes } from "node:crypto";
import { marketCartView } from "../../market-cart/cart.service.js";
import { prisma } from "../../../db/prisma.js";
import { HttpError } from "../../../auth/auth.errors.js";
import { listedStoreTenant } from "../../market-stores/directory.service.js";
import { checkoutSummary } from "../../market-cart/checkout.service.js";
import { assertMinimum } from "../../../services/storefront/order-terms.js";
import { requirePartner, hashToken } from "./config.js";

const LINK_TTL_MS = 15 * 60 * 1000;

// ── F10: payment links ───────────────────────────────────────────────────────

/** What the cart is: lines, quantities, prices, the address and the way it is received. */
export async function cartFingerprint(
  shopperId: string,
  storeId: string,
  addressId: string,
  fulfilment: string
) {
  const view = await marketCartView(shopperId, storeId);
  const group = view.stores[0];
  if (!group?.lines.length) return null;
  type Line = {
    variant: { id: string };
    quantity: number;
    livePriceIqd: number;
    addons: { id: string }[];
  };
  const lines = (group.lines as Line[])
    .map((line) =>
      [
        line.variant.id,
        line.quantity,
        line.livePriceIqd,
        line.addons
          .map((addon: { id: string }) => addon.id)
          .sort()
          .join("+"),
      ].join(":")
    )
    .sort();
  return {
    fingerprint: createHash("sha256")
      .update(JSON.stringify({ lines, addressId, fulfilment }))
      .digest("hex"),
    ready: group.ready,
  };
}

type Shopper = { id: string; phoneNormalized: string; fullName: string | null };

export async function createPaymentLink(
  shopper: Shopper,
  storeSlug: string,
  input: { addressId: string; fulfilment: "delivery" | "pickup" }
) {
  const config = requirePartner();
  const link = await prisma.shopperPartnerLink.findUnique({
    where: { shopperId_partner: { shopperId: shopper.id, partner: config.id } },
  });
  if (!link)
    throw new HttpError(
      422,
      "PARTNER_NOT_LINKED",
      `اربط حسابك بـ${config.name} أوّلاً — ادخل السوق من داخل التطبيق.`
    );
  const store = await listedStoreTenant(storeSlug);
  // A payment being handled for this store ends in its order first (ق-412): one cart, one payment.
  const inHand = await prisma.checkoutToken.count({
    where: { shopperId: shopper.id, storeId: store.id, status: "using" },
  });
  if (inHand)
    throw new HttpError(
      409,
      "PAYMENT_LINK_IN_PROGRESS",
      "دفعتك السابقة لهذا المتجر قيد الإكمال — انتظر دقائق وستظهر في طلباتك."
    );
  const summary = await checkoutSummary(shopper, storeSlug, {
    addressId: input.addressId,
    fulfilment: input.fulfilment,
  });
  assertMinimum(summary.subtotalIqd - summary.discountIqd, summary.store.minOrderIqd);
  if (!summary.ready || !summary.delivery.available)
    throw new HttpError(422, "CART_NOT_READY", summary.delivery.reason ?? "راجع سلّتك قبل الدفع.");
  const cart = await cartFingerprint(shopper.id, store.id, input.addressId, input.fulfilment);
  if (!cart) throw new HttpError(422, "CART_EMPTY", "لا توجد منتجات من هذا المتجر في سلتك.");
  // One live link per shopper and store: a new one replaces the old.
  await prisma.checkoutToken.updateMany({
    where: { shopperId: shopper.id, storeId: store.id, status: "issued" },
    data: { status: "replaced" },
  });
  const token = randomBytes(32).toString("base64url");
  const row = await prisma.checkoutToken.create({
    data: {
      tokenHash: hashToken(token),
      shopperId: shopper.id,
      storeId: store.id,
      partner: config.id,
      addressId: input.addressId,
      fulfilment: input.fulfilment,
      cartFingerprint: cart.fingerprint,
      amountIqd: summary.totalIqd,
      expiresAt: new Date(Date.now() + LINK_TTL_MS),
    },
  });
  return {
    linkId: row.id,
    partner: config.name,
    amountIqd: summary.totalIqd,
    expiresAt: row.expiresAt,
    deepLink: `${config.payUrl}?token=${encodeURIComponent(token)}&amount=${summary.totalIqd}`,
  };
}

export async function paymentLinkStatus(shopperId: string, linkId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(linkId))
    throw new HttpError(404, "PAYMENT_LINK_NOT_FOUND", "رابط الدفع غير موجود.");
  const row = await prisma.checkoutToken.findFirst({
    where: { id: linkId, shopperId },
    select: {
      id: true,
      status: true,
      refusal: true,
      amountIqd: true,
      expiresAt: true,
      orderId: true,
    },
  });
  if (!row) throw new HttpError(404, "PAYMENT_LINK_NOT_FOUND", "رابط الدفع غير موجود.");
  if (row.status === "issued" && row.expiresAt < new Date()) {
    await prisma.checkoutToken.updateMany({
      where: { id: row.id, status: "issued" },
      data: { status: "expired" },
    });
    return { link: { ...row, status: "expired" } };
  }
  return { link: row };
}
