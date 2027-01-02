/**
 * Plans and entitlements — merchants. Split verbatim from
 * entitlement.service.ts (review batch 4, ت-٢);
 * entitlement.service.ts re-exports what it always exported.
 */
import { Prisma } from "@prisma/client";
import {
  parseListLimit,
  readListCursor,
  keysetWhere,
  pageOf,
  encodeListCursor,
} from "../list-page.js";
import { prisma } from "../../db/prisma.js";
import { searchedIds } from "../platform-search.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { HttpError } from "../../auth/auth.errors.js";
import {
  planFacts,
  platformActorLabelFor,
  recordPlatformAuditEvent,
} from "../platform-audit.service.js";
import { nextMonthPrices, offerViews } from "./first-offer.js";
import { subscriptionSummary, merchantEntitlementsView } from "./subscribe.js";
import { activePlanForMerchant } from "./plans.js";
import { billingSummary } from "./billing.js";
import { replaceActiveSubscription, type PlanChange } from "./plan-change.js";
import { termsOf } from "./terms.js";
import { settleStoreDomains } from "../store-domain-pause.js";

/** The cursor's list kinds. One per list, so a cursor cannot cross lists. */
const MERCHANTS_KIND = "platform.merchants";

const UPGRADE_REQUESTS_KIND = "platform.upgrade-requests";

const DIRECTORY_ROW = {
  id: true,
  email: true,
  businessName: true,
  isActive: true,
  approvalStatus: true,
  createdAt: true,
  // ق-167: written by every creation path, read by nothing until now.
  ownerName: true,
  phoneNormalized: true,
  subscriptions: {
    where: { status: "active" },
    orderBy: { startedAt: "desc" },
    take: 1,
    select: {
      id: true,
      plan: { select: { code: true, name: true } },
      startedAt: true,
      endsAt: true,
      paidThrough: true,
    },
  },
  _count: { select: { stores: true } },
} satisfies Prisma.MerchantSelect;

const trialOf = (row?: Parameters<typeof subscriptionSummary>[0]) => {
  const { isTrial, trialEndsAt } = subscriptionSummary(row ?? null);
  return { isTrial, trialEndsAt };
};

/**
 * D-74: this took NO ARGUMENTS and returned every merchant on the platform, so
 * the owner's directory grew one row per signup forever and the query had no
 * ceiling at all. Newest first now, which is also the order the directory is
 * read in — the newest merchant is the one being looked for.
 */
export async function listMerchantsWithPlans(rawLimit?: unknown, rawCursor?: unknown, words = "") {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(MERCHANTS_KIND, rawCursor);
  const rows = await prisma.merchant.findMany({
    where: words
      ? { id: { in: await searchedIds("merchants", words, cursor, limit + 1) } }
      : keysetWhere("createdAt", "desc", cursor),
    select: DIRECTORY_ROW,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(MERCHANTS_KIND, last.createdAt, last.id)
  );
  const terms = await termsOf(
    prisma,
    page.flatMap((merchant) => merchant.subscriptions.map((row) => row.id))
  );
  const prices = await nextMonthPrices(prisma, terms.values());
  const offers = await offerViews(
    prisma,
    page.map(({ id, subscriptions: [held] }) => ({ id, planCode: held?.plan.code }))
  );
  const merchants = page.map((merchant) => ({
    // ق-181, ق-558: who is on a free month, and its last day.
    ...trialOf(merchant.subscriptions[0]),
    id: merchant.id,
    email: merchant.email,
    businessName: merchant.businessName,
    ownerName: merchant.ownerName,
    phone: merchant.phoneNormalized,
    isActive: merchant.isActive,
    // ق-498: a request not decided yet, or refused, is not a stopped merchant.
    approvalStatus: merchant.approvalStatus,
    storeCount: merchant._count.stores,
    plan: merchant.subscriptions[0]?.plan ?? null,
    subscribedAt: merchant.subscriptions[0]?.startedAt ?? null,
    // Phase 30: who is late, and until when each is paid.
    billingState: billingSummary(merchant.subscriptions[0] ?? null).state,
    paidThrough: merchant.subscriptions[0]?.paidThrough ?? null,
    // ق-415: what a month costs in his next payment.
    renewalPriceIqd: prices.get(merchant.subscriptions[0]?.id) ?? null,
    // ق-561: the first merchants' offer, while it is his to take or his price.
    offer: offers.get(merchant.id) ?? null,
  }));
  return { merchants, nextCursor };
}

/** What the person who changes a plan confirmed (ق-410) — see plan-change.ts. */
type PlanChangeAnswer = Pick<
  PlanChange,
  "expectedSubscriptionId" | "acceptLostDays" | "paymentMethod" | "paidAt"
>;
const changeAnswer = ({
  expectedSubscriptionId,
  acceptLostDays,
  paymentMethod,
  paidAt,
}: PlanChangeAnswer) => ({
  paymentMethod,
  paidAt,
  expectedSubscriptionId,
  acceptLostDays,
});

/**
 * Owner-driven manual assignment (billing automation arrives in phase 25).
 * 19-ب: `actor` is OPTIONAL because internal callers (the trial-expiry sweep)
 * assign plans with no platform actor behind them; the HTTP routes always pass
 * one, and when one is present the audit row commits with the assignment.
 */
export async function assignMerchantSubscription(
  merchantId: string,
  body: { planCode: string; paymentReceived?: boolean } & PlanChangeAnswer,
  actor?: PlatformActor
) {
  const merchant = await prisma.merchant.findUnique({
    where: { id: merchantId },
    select: { id: true, businessName: true, email: true },
  });
  if (!merchant) throw new HttpError(404, "RESOURCE_NOT_FOUND", "التاجر غير موجود.");
  const plan = await prisma.plan.findUnique({
    where: { code: body.planCode },
    select: { id: true, isActive: true, name: true },
  });
  if (!plan || !plan.isActive)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "الباقة المطلوبة غير متاحة.");
  await prisma.$transaction(async (tx) => {
    await replaceActiveSubscription(tx, merchantId, plan.id, {
      ...changeAnswer(body),
      paymentReceived: body.paymentReceived === true,
      recordedByLabel: actor ? await platformActorLabelFor(tx, actor) : "النظام",
    });
    if (actor) {
      await recordPlatformAuditEvent(tx, {
        entityType: "subscription",
        entityId: merchantId,
        entityLabel: merchant.businessName || merchant.email,
        action: "subscription_assigned",
        actor,
        metadata: {
          merchantId,
          ...planFacts({ code: body.planCode, name: plan.name }),
          paymentReceived: body.paymentReceived === true,
        },
      });
    }
  });
  await settleStoreDomains(merchantId);
  return merchantEntitlementsView(merchantId);
}

// ---------- plan upgrade requests (approved addition 2026-08-26) ----------

const upgradeRequestSelect = {
  id: true,
  status: true,
  note: true,
  createdAt: true,
  decidedAt: true,
  merchant: { select: { id: true, email: true, businessName: true } },
  requestedPlan: { select: { code: true, name: true, monthlyPriceIqd: true } },
} satisfies Prisma.PlanUpgradeRequestSelect;

/** Merchant-initiated upgrade (or downgrade) request; one pending request at a time. */
export async function createUpgradeRequest(merchantId: string, body: Record<string, unknown>) {
  if (typeof body.planCode !== "string")
    throw new HttpError(422, "INVALID_INPUT", "planCode مطلوب.");
  if (body.note !== undefined && (typeof body.note !== "string" || body.note.length > 500)) {
    throw new HttpError(422, "INVALID_INPUT", "الملاحظة يجب أن تكون نصاً لا يتجاوز 500 حرف.");
  }
  const plan = await prisma.plan.findUnique({
    where: { code: body.planCode },
    select: { id: true, isActive: true, isListed: true },
  });
  if (!plan?.isActive || !plan.isListed)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "الباقة المطلوبة غير متاحة.");
  const currentPlan = await activePlanForMerchant(prisma, merchantId);
  if (currentPlan.id === plan.id)
    throw new HttpError(422, "SAME_PLAN_REQUESTED", "أنت مشترك في هذه الباقة — لا حاجة لطلب جديد.");
  const pending = await prisma.planUpgradeRequest.findFirst({
    where: { merchantId, status: "pending" },
    select: { id: true },
  });
  if (pending)
    throw new HttpError(
      409,
      "DUPLICATE_UPGRADE_REQUEST",
      "لديك طلب ترقية قيد المراجعة بالفعل — يُحسم أولاً ثم يمكن إرسال طلب جديد."
    );
  return prisma.planUpgradeRequest.create({
    data: {
      merchantId,
      requestedPlanId: plan.id,
      note: typeof body.note === "string" ? body.note.trim() || null : null,
    },
    select: upgradeRequestSelect,
  });
}

/**
 * Owner queue: pending requests first (oldest first), then decided ones (newest decision first).
 */
/**
 * D-18: this read EVERY upgrade request ever made — decided ones are never
 * removed — and then re-sorted them in JavaScript into «pending first, then
 * decided newest-first».
 *
 * That arrangement cannot survive pagination and is not worth saving: a
 * partition computed over one page reorders rows differently on every page,
 * which is worse than one honest order. So the queue is newest-first, like
 * every other queue on the platform, and `pendingCount` travels with it so the
 * owner still sees at a glance how many are waiting — a number that used to be
 * derivable only by loading the entire history. `?status=pending` narrows to
 * exactly the ones needing a decision.
 */
export async function listUpgradeRequests(
  rawLimit?: unknown,
  rawCursor?: unknown,
  rawStatus?: unknown
) {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(UPGRADE_REQUESTS_KIND, rawCursor);
  const status = typeof rawStatus === "string" && rawStatus ? rawStatus : undefined;
  const [rows, pendingCount] = await Promise.all([
    prisma.planUpgradeRequest.findMany({
      where: { ...(status ? { status } : {}), ...keysetWhere("createdAt", "desc", cursor) },
      select: upgradeRequestSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    }),
    prisma.planUpgradeRequest.count({ where: { status: "pending" } }),
  ]);
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(UPGRADE_REQUESTS_KIND, last.createdAt, last.id)
  );
  return { requests: page, nextCursor, pendingCount };
}

/**
 * Approval assigns the plan through the same subscription write path,
 * atomically with the decision. 19-ب: the deciding actor is recorded HONESTLY —
 * a staff decision fills decided_by_staff_id and the label snapshot, never the
 * owner's column.
 */
/** An approved request's effect: the plan, if it is still offered, becomes his subscription. */
async function applyApprovedPlan(
  tx: Prisma.TransactionClient,
  merchantId: string,
  planId: string,
  change: PlanChange
) {
  // Re-checked inside the transaction: an archive racing this approval must
  // not assign a just-archived plan.
  const plan = await tx.plan.findUnique({
    where: { id: planId },
    select: { isActive: true },
  });
  if (!plan?.isActive) {
    throw new HttpError(
      409,
      "PLAN_NOT_AVAILABLE",
      "الباقة المطلوبة لم تعد متاحة — أُرشفت بعد إرسال الطلب."
    );
  }
  await replaceActiveSubscription(tx, merchantId, planId, change);
}

/** Claimed in one conditional write: of two decisions at the same moment, the second is told so. */
async function claimUpgradeRequest(
  tx: Prisma.TransactionClient,
  requestId: string,
  status: "approved" | "rejected"
) {
  // An approval and a rejection at the same moment both passed the «pending» read before it, and
  // the request could end «rejected» over a changed subscription (review batch 4, ت-٣).
  const claimed = await tx.planUpgradeRequest.updateMany({
    where: { id: requestId, status: "pending" },
    data: { status },
  });
  if (claimed.count !== 1) throw new HttpError(409, "ALREADY_DECIDED", "هذا الطلب محسوم بالفعل.");
}

export async function decideUpgradeRequest(
  requestId: string,
  actor: PlatformActor,
  action: "approve" | "reject",
  options: { paymentReceived?: boolean } & PlanChangeAnswer = {}
) {
  const request = await prisma.planUpgradeRequest.findUnique({
    where: { id: requestId },
    select: {
      id: true,
      status: true,
      merchantId: true,
      merchant: { select: { businessName: true, email: true } },
      requestedPlan: { select: { id: true, isActive: true, code: true, name: true } },
    },
  });
  if (!request) throw new HttpError(404, "RESOURCE_NOT_FOUND", "طلب الترقية غير موجود.");
  if (request.status !== "pending")
    throw new HttpError(409, "ALREADY_DECIDED", "هذا الطلب محسوم بالفعل.");
  const decided = await prisma.$transaction(async (tx) => {
    await claimUpgradeRequest(tx, requestId, action === "approve" ? "approved" : "rejected");
    if (action === "approve")
      await applyApprovedPlan(tx, request.merchantId, request.requestedPlan.id, {
        ...changeAnswer(options),
        paymentReceived: options.paymentReceived === true,
        recordedByLabel: await platformActorLabelFor(tx, actor),
      });
    const row = await tx.planUpgradeRequest.update({
      where: { id: requestId },
      data: {
        status: action === "approve" ? "approved" : "rejected",
        decidedAt: new Date(),
        ...(actor.kind === "platform_owner"
          ? { decidedById: actor.id }
          : { decidedByStaffId: actor.id, decidedByLabel: await platformActorLabelFor(tx, actor) }),
      },
      select: upgradeRequestSelect,
    });
    await recordPlatformAuditEvent(tx, {
      entityType: "upgrade_request",
      entityId: requestId,
      entityLabel: request.merchant.businessName || request.merchant.email,
      action: "upgrade_request_decided",
      actor,
      metadata: { decision: action, ...planFacts(request.requestedPlan) },
    });
    return row;
  });
  await settleStoreDomains(request.merchantId);
  return decided;
}
