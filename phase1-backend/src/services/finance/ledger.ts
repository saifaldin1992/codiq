/**
 * Finance — ledger. Split verbatim from finance.service.ts (review batch 2, ت-١٠);
 * finance.service.ts re-exports what it always exported.
 */
import type { LedgerEntry, Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { dbForStore } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import { activePlanForMerchant } from "../entitlement.service.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { recordPlatformAuditEvent } from "../platform-audit.service.js";
import { marketCommissionBps } from "./market-commission.js";
import { asOrderNumber } from "../order-tracking.service.js";

type DbClient = Prisma.TransactionClient | typeof prisma;

/** ADR-006: completed→returned reverses financially inside this window only. */
export const RETURN_REVERSAL_WINDOW_DAYS = 15;

export function commissionFor(subtotalIqd: number, commissionBps: number): number {
  return Math.round((subtotalIqd * commissionBps) / 10000);
}

/**
 * ONE CLOCK AND ONE GATE FOR EVERY LEDGER ENTRY AND EVERY SETTLEMENT.
 *
 * A ledger entry used to take its `createdAt` before its transaction committed,
 * so a settlement that read the ledger in between and closed at «now» missed
 * it — and so did the next settlement (it opens after that «now») and the
 * wallet. Settlements are immutable: the money was on no screen, forever.
 *
 * Every ledger write takes a SHARED advisory lock on its merchant before
 * stamping; every settlement (preview included) takes the EXCLUSIVE one before
 * reading the clock. Writers never wait for each other; a settlement waits for
 * writers already in flight (so it sees them), and writers arriving after it
 * wait for it and stamp later. Both stamps come from the DATABASE clock, so two
 * app instances whose clocks disagree cannot reopen the hole. Truncated to the
 * millisecond, all a JS Date carries, so `periodTo` round-trips exactly.
 *
 * Periods are `(previous.periodTo, to]` (review batch 2, م-١١), so a settlement
 * closes ONE millisecond before its gate opened: a writer released by it may
 * stamp that same millisecond, and must land in the next period, not between.
 * The key differs from `codiq_settlement:` (the contiguity trigger's lock).
 */
export async function ledgerClock(
  tx: DbClient,
  merchantId: string,
  mode: "write" | "settle"
): Promise<Date> {
  const key = `codiq_ledger:${merchantId}`;
  if (mode === "write") await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtext(${key}))`;
  else await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
  const rows = await tx.$queryRaw<Array<{ now: Date }>>`
    SELECT date_trunc('milliseconds', clock_timestamp()) AS now`;
  const now = rows[0]!.now;
  return mode === "write" ? now : new Date(now.valueOf() - 1);
}

/**
 * 19-د: `loyaltyDiscountIqd` is REQUIRED, not optional with a zero default.
 *
 * The defect this closes was exactly an omission — the caller had the number in
 * hand and simply did not pass it, and nothing downstream could tell. A required
 * field makes the next caller answer the question at compile time instead of
 * silently booking a payout larger than the cash the courier collected.
 *
 * ── THE COMMISSION BASE EXCLUDES THE LOYALTY DISCOUNT, BY DECISION ───────────
 * OWNER DECISION, 2026-09-04, asked and answered explicitly: «لا». Redeemed
 * points do NOT reduce the commission base. `commissionFor` is fed
 * `subtotal − coupon` and nothing else — the coupon reduces it (20B-1 §8.4),
 * loyalty does not. The reasoning is that points are a debt the merchant sold
 * himself on an earlier order; the platform does not carry its cost.
 *
 * SO THE ASYMMETRY BELOW IS THE FEATURE, NOT AN OVERSIGHT. `loyaltyDiscountIqd`
 * is stored beside the base and subtracted only in the PAYOUT readers
 * (`netPayout` in finance/account.ts and the analytics copy),
 * never inside `commissionFor`. Folding it into `input.subtotalIqd` here is a
 * one-line change that looks like tidying, produces a correct-looking payout,
 * and MOVES REAL MONEY out of the platform's commission on every redemption.
 * Do not make it without a new owner decision replacing the one above.
 */
export async function recordOrderCompletion(
  tx: DbClient,
  input: {
    storeId: string;
    orderId: string;
    subtotalIqd: number;
    deliveryFeeIqd: number;
    loyaltyDiscountIqd: number;
    /** ق-408: what reached him without passing through Codiq (`merchantTakesIqd`). */
    receivedByMerchantIqd: number;
    platformDiscountIqd?: number;
    /** ق-300: the market brought the order — its rate, not the plan's. */
    viaMarket: boolean;
  }
) {
  const store = await tx.store.findUnique({
    where: { id: input.storeId },
    select: { merchantId: true },
  });
  if (!store) throw new HttpError(404, "STORE_NOT_FOUND", "المتجر غير موجود.");
  const plan = await activePlanForMerchant(tx, store.merchantId);
  const bps = input.viaMarket ? await marketCommissionBps(tx) : plan.commissionBps;
  const createdAt = await ledgerClock(tx, store.merchantId, "write");
  await tx.ledgerEntry.create({
    data: {
      createdAt,
      merchantId: store.merchantId,
      storeId: input.storeId,
      orderId: input.orderId,
      entryType: "order_completed",
      subtotalIqd: input.subtotalIqd,
      deliveryFeeIqd: input.deliveryFeeIqd,
      loyaltyDiscountIqd: input.loyaltyDiscountIqd,
      receivedByMerchantIqd: input.receivedByMerchantIqd,
      // Marketplace M8b: recorded, never deducted — the platform pays it.
      platformDiscountIqd: input.platformDiscountIqd ?? 0,
      commissionIqd: commissionFor(input.subtotalIqd, bps),
      commissionBps: bps,
      planCode: plan.code,
    },
  });
}

/**
 * The amounts a reversal copies from the completion it undoes — every money term, so a
 * term added to the completion (points, 19-د; paid directly, ج-1) cannot be forgotten in
 * one of the two reversal paths.
 */
function reversalOf(completion: LedgerEntry) {
  return {
    merchantId: completion.merchantId,
    storeId: completion.storeId,
    orderId: completion.orderId,
    subtotalIqd: completion.subtotalIqd,
    deliveryFeeIqd: completion.deliveryFeeIqd,
    loyaltyDiscountIqd: completion.loyaltyDiscountIqd ?? 0,
    receivedByMerchantIqd: completion.receivedByMerchantIqd,
    platformDiscountIqd: completion.platformDiscountIqd,
    commissionIqd: completion.commissionIqd,
    commissionBps: completion.commissionBps,
    planCode: completion.planCode,
  };
}

type ReturnReversalOutcome = "reversed" | "outside_window" | "no_completion_entry";

export async function recordOrderReturn(
  tx: DbClient,
  input: { storeId: string; orderId: string; now?: Date }
): Promise<ReturnReversalOutcome> {
  const completion = await tx.ledgerEntry.findFirst({
    where: { storeId: input.storeId, orderId: input.orderId, entryType: "order_completed" },
    orderBy: { createdAt: "desc" },
  });
  if (!completion) return "no_completion_entry";
  const alreadyReversed = await tx.ledgerEntry.findFirst({
    // An owner's manual reversal is the order's reversal too (one per order, enforced since
    // migration 20261129100000): an automatic one beside it would subtract the money twice.
    where: { orderId: input.orderId, entryType: { in: ["order_returned", "manual_adjustment"] } },
    select: { id: true },
  });
  if (alreadyReversed) return "reversed";
  const now = input.now ?? new Date();
  const windowMs = RETURN_REVERSAL_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  if (now.valueOf() - completion.createdAt.valueOf() > windowMs) return "outside_window";
  const createdAt = await ledgerClock(tx, completion.merchantId, "write");
  await tx.ledgerEntry.create({
    data: {
      createdAt,
      ...reversalOf(completion),
      entryType: "order_returned",
      note: "automatic_return_reversal",
    },
  });
  return "reversed";
}

/** ق-498: an order is named as people name it, by its store and its number there. */
async function orderNamed(slug: string, orderNumber: string): Promise<string> {
  const store = await prisma.store.findUnique({ where: { slug }, select: { id: true } });
  if (store) {
    const db = await dbForStore(store.id);
    const where = { storeId: store.id, orderNumber };
    const order = await db.storeOrder.findFirst({ where, select: { id: true } });
    if (order) return order.id;
  }
  throw new HttpError(404, "RESOURCE_NOT_FOUND", "لا يوجد طلب بهذا الرقم في المتجر.");
}

/** The sale an owner may reverse by hand, and its order's number; refused in words otherwise. */
async function reversibleSale(db: DbClient, orderId: string) {
  const completion = await db.ledgerEntry.findFirst({
    where: { orderId, entryType: "order_completed" },
    orderBy: { createdAt: "desc" },
  });
  if (!completion) throw new HttpError(404, "RESOURCE_NOT_FOUND", "لا يوجد قيد إتمام لهذا الطلب.");
  const reversed = await db.ledgerEntry.findFirst({
    where: { orderId, entryType: { in: ["order_returned", "manual_adjustment"] } },
    select: { id: true },
  });
  if (reversed) throw new HttpError(409, "ALREADY_REVERSED", "هذا الطلب معكوس مالياً بالفعل.");
  const order = await db.storeOrder.findUnique({
    where: { id: orderId },
    select: { status: true, orderNumber: true },
  });
  if (order?.status !== "returned")
    throw new HttpError(422, "ORDER_NOT_RETURNED", "التسوية اليدوية متاحة للطلبات المرتجعة فقط.");
  return { completion, orderNumber: order.orderNumber };
}

/** ق-514: what the reversal would take back, for the question before it is written. */
export async function previewReturnAdjustment(input: { storeSlug: string; orderNumber: string }) {
  const orderId = await orderNamed(input.storeSlug, asOrderNumber(input.orderNumber));
  const { completion, orderNumber } = await reversibleSale(prisma, orderId);
  const { subtotalIqd, commissionIqd } = completion;
  return { orderNumber, subtotalIqd, commissionIqd };
}

/** Owner-authored reversal for a return outside the automatic window (append-only). */
export async function createManualReturnAdjustment(
  actor: PlatformActor,
  input: { storeSlug: string; orderNumber: string; note?: unknown }
) {
  const note =
    typeof input.note === "string" && input.note.trim() ? input.note.trim().slice(0, 500) : null;
  const orderId = await orderNamed(input.storeSlug, asOrderNumber(input.orderNumber));
  return prisma.$transaction(async (tx) => {
    // The order row is locked first: two clicks at once both read «not reversed yet» and both
    // wrote a reversal (review batch 2, م-١٠). The second now waits, then sees the first.
    await tx.$queryRaw`SELECT id FROM store_orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    const { completion, orderNumber } = await reversibleSale(tx, orderId);
    const entry = await tx.ledgerEntry.create({
      data: {
        createdAt: await ledgerClock(tx, completion.merchantId, "write"),
        ...reversalOf(completion),
        entryType: "manual_adjustment",
        note: note ?? "manual_late_return_reversal",
      },
    });
    // 19-ب: a manual reversal of real money commits with its record or not at all.
    await recordPlatformAuditEvent(tx, {
      entityType: "ledger_adjustment",
      entityId: entry.id,
      entityLabel: orderNumber,
      action: "adjustment_created",
      actor,
      metadata: {
        orderId,
        subtotalIqd: completion.subtotalIqd,
        commissionIqd: completion.commissionIqd,
      },
    });
    return entry;
  });
}
