/**
 * Market checkout — place. Split verbatim from checkout.service.ts (review batch 2, ت-١٢);
 * checkout.service.ts re-exports what it always exported.
 */
import { listedStoreTenant } from "../../market-stores/directory.service.js";
import { HttpError } from "../../../auth/auth.errors.js";
import { paymentsMode } from "../../market-payments/providers.js";
import { priorSucceededCheckout, checkout } from "../../../services/storefront.service.js";
import { perOption } from "../../../services/storefront/order-lines.js";
import { MAX_CART_QUANTITY } from "../../../services/storefront/shared.js";
import { prisma } from "../../../db/prisma.js";
import {
  confirmInstalmentPlan,
  abandonInstalmentPlan,
  attachInstalmentPlan,
  openCardSession,
  cancelUnpaidOrder,
} from "../../market-payments/payments.service.js";
import { ensureHandoverCode } from "../../market-orders/after-sales.service.js";
import { repriceMarketLines } from "../cart.service.js";
import { type ShopperRef, shopperAddress, customerForShopper } from "./customer.js";
import { goodsToCover } from "./summary.js";
import { assertShopperMayBuy } from "../../market-account/phone.js";

export async function placeMarketOrder(
  shopper: ShopperRef,
  storeSlug: string,
  input: {
    addressId?: string;
    fulfilment: "delivery" | "pickup";
    contact?: { recipientName: string; phoneContact: string } | null;
    paymentMethodCode: string;
    couponCode?: string | null;
    note?: string | null;
    secondPhone?: string | null;
    platformCouponWalletId?: string | null;
    instalmentPaymentId?: string | null;
    instalmentCode?: string | null;
  },
  pressKey: unknown,
  options: { paidByPartner?: boolean } = {}
) {
  // No order before he proved who he is: the phone he typed alone proves nothing.
  const phoneResult = await assertShopperMayBuy(shopper.id);
  const store = await listedStoreTenant(storeSlug);
  // Marketplace M13a: an online method is the market's, not the store's.
  const marketPayment =
    input.paymentMethodCode === "market_card"
      ? ("card" as const)
      : input.paymentMethodCode === "market_instalments"
        ? ("instalments" as const)
        : input.paymentMethodCode === "market_partner"
          ? ("partner" as const)
          : undefined;
  // M13b: «paid by the partner» is said only by the partner's signed call, never by the shopper's
  // request.
  const byStoreCard = input.paymentMethodCode === "card"; // ق-550: a store's own checkout alone
  if (byStoreCard || (marketPayment === "partner" && !options.paidByPartner))
    throw new HttpError(422, "PAYMENT_METHOD_NOT_SUPPORTED", "وسيلة الدفع غير مدعومة.");
  if ((marketPayment === "card" || marketPayment === "instalments") && paymentsMode() === "off")
    throw new HttpError(422, "PAYMENT_METHOD_NOT_SUPPORTED", "الدفع الإلكترونيّ غير متاح الآن.");
  const cardLink = async (order: CardOrder) =>
    marketPayment === "card"
      ? { payment: await openCardSession({ ...order, storeId: store.id }, shopper.id) }
      : {};
  // ق-318: no address for a cart that is all digital — the store checkout below decides, and
  // refuses (INVALID_ADDRESS) the moment one line would have to travel.
  const address = input.addressId ? await shopperAddress(shopper.id, input.addressId) : null;
  const customerId = await customerForShopper(
    store.id,
    shopper,
    address?.recipientName ?? shopper.fullName ?? input.contact?.recipientName ?? ""
  );
  // ق-525: a pick-up asks for his name and number alone; what he left out is his account's.
  const contact = input.contact ?? {
    recipientName: address?.recipientName ?? shopper.fullName ?? "",
    phoneContact: address?.phoneNormalized ?? shopper.phoneNormalized,
  };

  // A repeated tap with the same key is the same order, whatever the cart now holds.
  const { key: idempotencyKey, prior } = await attemptUnder(
    store.id,
    customerId,
    pressKey,
    options.paidByPartner
  );
  // A card order's lost answer carried its payment link: the replay carries it again.
  if (prior) return { replayed: true, order: prior, ...(await cardLink(prior)) };

  const cart = await prisma.marketCart.findUnique({
    where: { shopperId: shopper.id },
    select: { id: true },
  });
  const lines = cart
    ? await prisma.marketCartItem.findMany({
        where: { cartId: cart.id, storeId: store.id },
        orderBy: { createdAt: "asc" },
      })
    : [];
  if (!lines.length)
    throw new HttpError(422, "CART_EMPTY", "لا توجد منتجات من هذا المتجر في سلتك.");

  // Move the lines into the shopper's own cart at this store, replacing whatever it held.
  const raceWon = async () => {
    const won = await winnerOfRace(store.id, customerId, idempotencyKey);
    return won ? { replayed: true, order: won, ...(await cardLink(won)) } : null;
  };
  const storeCartVersion = await prisma
    .$transaction(async (tx) => {
      const existing = await tx.shoppingCart.findFirst({
        where: { storeId: store.id, customerId, ownerKind: "customer", status: "active" },
        select: { id: true },
      });
      const storeCart =
        existing ??
        (await tx.shoppingCart.create({
          data: { storeId: store.id, customerId, ownerKind: "customer", status: "active" },
          select: { id: true },
        }));
      await tx.cartItem.deleteMany({ where: { cartId: storeCart.id, storeId: store.id } });
      await tx.cartItem.createMany({
        data: perOption(lines).map((line) => ({
          cartId: storeCart.id,
          storeId: store.id,
          productId: line.productId,
          variantId: line.variantId,
          quantity: Math.min(line.quantity, MAX_CART_QUANTITY),
          priceSnapshotIqd: line.priceSnapshotIqd,
          addonIds: line.addonIds,
          addonsSnapshotIqd: line.addonsSnapshotIqd,
        })),
      });
      const bumped = await tx.shoppingCart.update({
        where: { id: storeCart.id },
        data: { version: { increment: 1 }, lastActivityAt: new Date() },
        select: { version: true },
      });
      return bumped.version;
    })
    .catch(async (error: unknown) => {
      // two taps at once each create the store cart: the second meets the first's row
      if (lostRace(error)) {
        const won = await raceWon();
        if (won) return won;
      }
      throw error;
    });
  if (typeof storeCartVersion !== "number") return storeCartVersion;

  // Instalments: the lender's code approves the plan BEFORE the order is placed, on the goods it
  // will cover.
  let plan: { id: string; amountIqd: number } | null = null;
  if (marketPayment === "instalments") {
    const goods = await goodsToCover(shopper, storeSlug, input);
    plan = await confirmInstalmentPlan(
      shopper,
      store.id,
      input.instalmentPaymentId,
      input.instalmentCode,
      goods
    );
  }

  // The alternate number reaches the store on the order itself, where the courier reads it.
  const extra = [
    address?.altPhoneNormalized ? `رقم بديل: 0${address.altPhoneNormalized.slice(4)}` : null,
    input.note?.trim() || null,
  ]
    .filter(Boolean)
    .join(" — ");
  try {
    const result = await checkout(store.id, customerId, {
      idempotencyKey,
      cartVersion: storeCartVersion,
      address: address && {
        recipientName: address.recipientName,
        fullAddress: `${address.district.nameAr} — ${address.addressLine}`,
        city: address.district.nameAr,
        governorate: address.governorateKey,
        phoneContact: address.phoneNormalized,
      },
      paymentMethodCode: input.paymentMethodCode,
      couponCode: input.couponCode ?? undefined,
      note: extra || undefined,
      secondPhone: input.secondPhone || undefined,
      fulfilment: input.fulfilment,
      contact,
      platformCouponWalletId: input.platformCouponWalletId ?? undefined,
      marketPayment,
      phoneResult,
      viaMarket: true,
      marketLines: lines,
    });
    // The shopper's receipt code, issued with the order (idempotent on a replay).
    await ensureHandoverCode(result.order.id, store.id);
    if (plan) {
      const order = result.order;
      const covered =
        order.subtotalIqd -
        order.discountIqd -
        order.loyaltyDiscountIqd -
        order.platformDiscountIqd;
      if (covered !== plan.amountIqd) {
        await cancelUnpaidOrder({ ...order, storeId: store.id }, plan.id, "تغيّر مبلغ التقسيط.");
        await abandonInstalmentPlan(plan.id);
        throw new HttpError(
          422,
          "INSTALMENT_AMOUNT_CHANGED",
          "تغيّر مبلغ الطلب منذ اخترت التقسيط — اختر المدّة من جديد."
        );
      }
      await attachInstalmentPlan(plan.id, order.id);
    }
    const payment = await cardLink(result.order);
    // Bought, and its payment open: only now do those lines leave the market cart — a refused
    // plan or gateway sends the shopper back to a cart that still holds them. Lines added
    // meanwhile stay.
    if (cart) await clearBought(cart.id, store.id, result.order.items);
    return { replayed: result.replayed, order: result.order, ...payment };
  } catch (error) {
    // A double tap: both copied the cart, so each bumped its version and the slower one lost the
    // race (or saw the winner's order under a fingerprint with the older version). The order
    // stands — the loser answers with it, and must not drop the plan the winner attached.
    if (lostRace(error)) {
      const won = await raceWon();
      if (won) return won;
    }
    // An order placed before the failure keeps its plan: the catch-up ties the two (ق-411).
    const standing = plan && (await priorSucceededCheckout(store.id, customerId, idempotencyKey));
    if (plan && !standing) await abandonInstalmentPlan(plan.id).catch(() => undefined);
    if (error instanceof HttpError && error.code === "CART_PRICE_CHANGED")
      await repriceMarketLines(shopper.id, store.id);
    throw error;
  }
}

type CardOrder = { id: string; totalIqd: number; orderNumber: string; version: number };

/**
 * What follows a placed order, for one whose placing was cut off after it (ق-412): the receipt
 * code, and its lines out of the market cart. Doing it twice changes nothing.
 */
export async function finishPlacing(
  shopperId: string,
  storeId: string,
  order: { id: string; items: { variantId: string | null }[] }
) {
  await ensureHandoverCode(order.id, storeId);
  const cart = await prisma.marketCart.findUnique({ where: { shopperId }, select: { id: true } });
  if (cart) await clearBought(cart.id, storeId, order.items);
}

async function clearBought(cartId: string, storeId: string, items: { variantId: string | null }[]) {
  const variantIds = items.map((item) => item.variantId).filter((id): id is string => Boolean(id));
  await prisma.marketCartItem.deleteMany({
    where: { cartId, storeId, variantId: { in: Array.from(new Set(variantIds)) } },
  });
  await prisma.marketCart.update({ where: { id: cartId }, data: { version: { increment: 1 } } });
}

// The loser's answers: the version moved, the key's row holds the winner's fingerprint, or the
// winner's row or cart was inserted first (a unique violation). Each is answered with the winner's
// order only if one succeeded under this key — otherwise the error stands.
const RACE_CODES = new Set(["CART_VERSION_CONFLICT", "IDEMPOTENCY_KEY_REUSED"]);
const lostRace = (error: unknown) =>
  error instanceof HttpError
    ? RACE_CODES.has(error.code)
    : (error as { code?: unknown } | null)?.code === "P2002";

/**
 * The key this press works under, and the order it already placed. An order that was cancelled
 * answers for nothing any more (ق-432): its key then means the attempt after it — one key again,
 * so a double tap of that attempt is still one order. A partner's payment is for one order only.
 */
async function attemptUnder(
  storeId: string,
  customerId: string,
  pressKey: unknown,
  onlyOnce = false
) {
  let key = pressKey;
  for (;;) {
    const prior = await priorSucceededCheckout(storeId, customerId, key);
    if (prior?.status !== "cancelled" || onlyOnce) return { key, prior };
    key = `after-cancelled:${prior.id}`;
  }
}

/** The other tap's order, given a second to commit. */
async function winnerOfRace(storeId: string, customerId: string, idempotencyKey: unknown) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const won = await priorSucceededCheckout(storeId, customerId, idempotencyKey);
    if (won) return won.status === "cancelled" ? null : won;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
}
