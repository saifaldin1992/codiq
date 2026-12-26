/**
 * F10, ق-412 — the partner's signed report that it took the money for a link.
 *
 * Three answers, and each is true when it is given:
 *   { ok: true, orderId }                    the order stands and is paid;
 *   { ok: false, refund: true, reason }      nothing stands: the partner gives the money back;
 *   { ok: false, refund: false, retryLater } not known yet: ask again.
 *
 * The link is claimed first, with the time and the partner's reference. Whoever handles it — the
 * report, its repeat after a cut-off, or the worker's sweep — starts by looking for the order this
 * link already placed (its key is the link's own), so one payment ends in one order, and money is
 * never sent back while an order stands on it.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../../auth/auth.errors.js";
import { dbForMarket } from "../../../db/tenant-router.js";
import { logger } from "../../../logging/logger.js";
import { priorSucceededCheckout } from "../../../services/storefront.service.js";
import { finishPlacing, placeMarketOrder } from "../../market-cart/checkout.service.js";
import { cancelUnpaidOrder, partnerRefunded } from "../../market-payments/payments.service.js";
import { phoneOf } from "../../market-account/shopper-auth.js";
import { hashToken, requirePartner, signatureOk } from "./config.js";
import { cartFingerprint } from "./links.js";

/** A checkout takes seconds: a claim older than this was cut off. */
const CLAIM_MS = 2 * 60 * 1000;
/** The partner's repeats come first; the worker takes what is left after this. */
const SWEEP_AFTER_MS = 10 * 60 * 1000;
const BATCH = 50;
/** A link belongs to the market, and every market store lives in the shared cell (ق-255). */
const db = () => dbForMarket();

const LINK = {
  shopper: { select: { id: true, phoneNormalized: true, fullName: true } },
  store: { select: { slug: true } },
} satisfies Prisma.CheckoutTokenInclude;
type Link = Prisma.CheckoutTokenGetPayload<{ include: typeof LINK }>;
type Report = { token: string; partnerAccountId: string; amountIqd: number; paymentRef: string };
type PlacedOrder = NonNullable<Awaited<ReturnType<typeof priorSucceededCheckout>>>;

const goesBack = (reason: string) => ({ ok: false as const, refund: true, reason });
const inProgress = () => ({
  ok: false as const,
  refund: false,
  retryLater: true,
  reason: "LINK_IN_PROGRESS",
});

/** What the partner sent, once its signature is found right. */
function readSigned(secret: string, rawBody: Buffer, signature: string | undefined) {
  if (!signatureOk(secret, rawBody, signature)) {
    logger.warn("security.refused", { reason: "partner_payment_signature" });
    throw new HttpError(401, "PARTNER_SIGNATURE_INVALID", "توقيع الطلب غير صحيح.");
  }
  try {
    return JSON.parse(rawBody.toString("utf8")) as Partial<Record<keyof Report, unknown>> | null;
  } catch {
    throw new HttpError(400, "PARTNER_BODY_INVALID", "جسم الطلب غير صالح.");
  }
}

const isRef = (ref: unknown): ref is string =>
  typeof ref === "string" && ref.length > 0 && ref.length <= 120;
const incomplete = () => new HttpError(422, "PARTNER_BODY_INVALID", "جسم الطلب ناقص.");

function readReport(secret: string, rawBody: Buffer, signature: string | undefined): Report {
  const body = readSigned(secret, rawBody, signature);
  if (
    typeof body?.token !== "string" ||
    typeof body.partnerAccountId !== "string" ||
    !Number.isInteger(body.amountIqd) ||
    !isRef(body.paymentRef)
  )
    throw incomplete();
  return body as Report;
}

/** ق-514: the partner's signed word that the money of a payment went back to the shopper. */
export async function completeRefund(rawBody: Buffer, signature: string | undefined) {
  const config = requirePartner();
  const body = readSigned(config.secret, rawBody, signature);
  if (!isRef(body?.paymentRef) || !Number.isInteger(body.amountIqd)) throw incomplete();
  return partnerRefunded(config.id, body.paymentRef, body.amountIqd as number);
}

/** What a payment already recorded under this reference means for the report, if there is one. */
async function recordedPayment(partner: string, paymentRef: string, orderId: string | null) {
  const paid = await db().marketPayment.findUnique({
    where: { provider_providerRef: { provider: partner, providerRef: paymentRef } },
    select: { orderId: true, status: true },
  });
  if (!paid) return null;
  // The SAME report again — its first answer was lost — is paid, not refunded (batch 2, ح-٢).
  if (orderId && orderId === paid.orderId)
    return { ok: true as const, duplicate: true, orderId: paid.orderId };
  // One payment pays one order: sent for a second link, it stays with the order it paid.
  return {
    ok: false as const,
    refund: paid.status !== "paid",
    reason: "PAYMENT_ALREADY_USED",
    orderId: paid.orderId,
  };
}

export async function completePaymentLink(rawBody: Buffer, signature: string | undefined) {
  const config = requirePartner();
  const report = readReport(config.secret, rawBody, signature);
  const found = await db().checkoutToken.findUnique({
    where: { tokenHash: hashToken(report.token) },
    include: LINK,
  });
  const link = found?.partner === config.id ? found : null;
  const recorded = await recordedPayment(config.id, report.paymentRef, link?.orderId ?? null);
  if (recorded) return recorded;
  if (!link) return goesBack("LINK_UNKNOWN");
  if (link.status === "used") return { ...goesBack("LINK_USED"), orderId: link.orderId };
  if (link.status !== "issued" && link.status !== "using")
    return goesBack(`LINK_${link.status.toUpperCase()}`);
  // Another payment holds this link: this one is answered when that one has ended.
  if (link.paymentRef && link.paymentRef !== report.paymentRef) return inProgress();
  if (!(await claim(link, report.paymentRef, CLAIM_MS))) return inProgress();

  const standing = await orderOfLink(link);
  if (standing) return finishStanding(link, report.paymentRef, standing);
  const refusal = await refusalOf(link, report);
  if (refusal) return refuse(link, refusal);
  return place(link, report.paymentRef);
}

/** One handler at a time: an unused link, or one whose handler stopped `after` ago. */
async function claim(link: Link, paymentRef: string, after: number): Promise<boolean> {
  const now = new Date();
  if (link.status === "using") {
    const since = link.claimedAt ?? link.createdAt;
    if (now.valueOf() - since.valueOf() < after) return false;
  }
  const claimed = await db().checkoutToken.updateMany({
    where: { id: link.id, status: link.status, claimedAt: link.claimedAt },
    data: { status: "using", claimedAt: now, paymentRef },
  });
  return claimed.count === 1;
}

const keyOf = (link: Link) => `partner-link-${link.id}`;

async function orderOfLink(link: Link) {
  const customer = await db().customer.findFirst({
    where: { storeId: link.storeId, shopperId: link.shopperId },
    select: { id: true },
  });
  return customer && (await priorSucceededCheckout(link.storeId, customer.id, keyOf(link)));
}

/** Why nothing may be placed for this report; null when it may. */
async function refusalOf(link: Link, report: Report): Promise<string | null> {
  if (link.expiresAt < new Date()) return "LINK_EXPIRED";
  const account = await db().shopperPartnerLink.findUnique({
    where: { shopperId_partner: { shopperId: link.shopperId, partner: link.partner } },
  });
  if (account?.partnerAccountId !== report.partnerAccountId) return "ACCOUNT_MISMATCH";
  if (report.amountIqd !== link.amountIqd) return "AMOUNT_MISMATCH";
  const cart = await cartFingerprint(link.shopperId, link.storeId, link.addressId, link.fulfilment);
  if (cart?.fingerprint !== link.cartFingerprint) return "CART_CHANGED";
  return cart.ready ? null : "OUT_OF_STOCK";
}

async function refuse(link: Link, reason: string) {
  await db().checkoutToken.updateMany({
    where: { id: link.id, status: "using" },
    data: { status: "refused", refusal: reason },
  });
  return goesBack(reason);
}

/** The order goes, then the money: an order that cannot be cancelled keeps what paid for it. */
async function undo(link: Link, order: PlacedOrder, reason: string, note: string) {
  const gone = await cancelUnpaidOrder({ ...order, storeId: link.storeId }, link.id, note);
  return gone ? refuse(link, reason) : inProgress();
}

async function place(link: Link, paymentRef: string) {
  try {
    const { order } = await placeMarketOrder(
      { ...link.shopper, phoneNormalized: phoneOf(link.shopper) },
      link.store.slug,
      {
        addressId: link.addressId,
        fulfilment: link.fulfilment as "delivery" | "pickup",
        paymentMethodCode: "market_partner",
      },
      keyOf(link),
      { paidByPartner: true }
    );
    return await finish(link, paymentRef, order);
  } catch (error) {
    if (!(error instanceof HttpError))
      logger.warn("payments.partner_checkout_failed", {
        linkId: link.id,
        reason: (error as Error).message,
      });
    // Told to refund, so nothing may stand: the failure may have come after the order.
    const standing = await orderOfLink(link);
    if (standing) return finishStanding(link, paymentRef, standing);
    return refuse(link, error instanceof HttpError ? error.code : "CHECKOUT_FAILED");
  }
}

/** The order exists: its payment is recorded and the link is used, together. */
async function finish(link: Link, paymentRef: string, order: PlacedOrder) {
  if (["cancelled", "rejected", "returned"].includes(order.status))
    return refuse(link, "ORDER_CANCELLED");
  if (order.totalIqd !== link.amountIqd) {
    // The prices moved under the lock.
    logger.warn("payments.partner_amount_drift", { linkId: link.id });
    return undo(link, order, "AMOUNT_MISMATCH", "تغيّر المبلغ عند الدفع من التطبيق الشريك.");
  }
  const now = new Date();
  try {
    await db().$transaction([
      db().checkoutToken.update({
        where: { id: link.id, status: "using" },
        data: { status: "used", usedAt: now, orderId: order.id },
      }),
      db().marketPayment.create({
        data: {
          shopperId: link.shopperId,
          storeId: link.storeId,
          orderId: order.id,
          method: "partner",
          provider: link.partner,
          providerRef: paymentRef,
          status: "paid",
          amountIqd: link.amountIqd,
          paidAt: now,
          expiresAt: now,
        },
      }),
    ]);
  } catch (error) {
    const recorded = await recordedPayment(link.partner, paymentRef, order.id);
    // Another handler finished it meanwhile: the same answer.
    if (recorded?.ok) return recorded;
    if (recorded) {
      const undone = await undo(link, order, recorded.reason, "الدفعة نفسها سُجّلت لطلب آخر.");
      return undone.refund ? recorded : undone;
    }
    // Another handler refused the link and the partner was told to refund: the order follows.
    const { status, refusal } = await db().checkoutToken.findUniqueOrThrow({
      where: { id: link.id },
      select: { status: true, refusal: true },
    });
    if (status === "refused")
      return undo(link, order, refusal ?? "CHECKOUT_FAILED", "أُعيد مبلغ التطبيق الشريك.");
    // The order stands and is paid for; only its record is missing. Asked again, it is written.
    logger.error("payments.partner_record_failed", { linkId: link.id, err: error });
    return inProgress();
  }
  return { ok: true as const, orderId: order.id, orderNumber: order.orderNumber };
}

/** An order placed before the cut-off: finished, and so is what follows a placed order. */
async function finishStanding(link: Link, paymentRef: string, order: PlacedOrder) {
  const answer = await finish(link, paymentRef, order);
  if (answer.ok)
    await finishPlacing(link.shopperId, link.storeId, order).catch((error: Error) =>
      logger.warn("payments.partner_after_order_failed", { linkId: link.id, reason: error.message })
    );
  return answer;
}

/**
 * The worker's pass over reports that were cut off and not repeated: the money was taken, so an
 * order that stands is finished. Without one nothing was placed: the link closes once its time is
 * over, and the partner is told to refund when it asks.
 */
export async function partnerLinksSweep(now = new Date()) {
  const stuck = await db().checkoutToken.findMany({
    where: { status: "using", claimedAt: { lt: new Date(now.valueOf() - SWEEP_AFTER_MS) } },
    include: LINK,
    orderBy: { claimedAt: "asc" },
    take: BATCH,
  });
  let finished = 0;
  for (const link of stuck) {
    if (!link.paymentRef || !(await claim(link, link.paymentRef, SWEEP_AFTER_MS))) continue;
    const standing = await orderOfLink(link);
    if (standing) {
      if ((await finishStanding(link, link.paymentRef, standing)).ok) finished += 1;
    } else if (link.expiresAt < now) {
      await refuse(link, "INTERRUPTED");
      logger.error("payments.partner_payment_without_order", { linkId: link.id });
    }
  }
  return { stuck: stuck.length, finished };
}
