/**
 * codiq phase 17 — public merchant self-registration with owner approval policy
 * (ADR-006). The platform setting `merchant_self_registration_mode` decides:
 * "auto" (default) activates the merchant and first store immediately, "manual"
 * parks the application as pending — login is refused and the store stays
 * inactive until the platform owner approves.
 */
import { assertPhoneIsFree } from "../auth/auth.service.js";
import { EMAIL_TAKEN_ON_PLATFORM, HttpError } from "../auth/auth.errors.js";
import {
  createPasswordHash,
  createTypedSession,
  normalizeEmail,
  normalizeIraqiMobile,
  normalizeOwnerName,
} from "../auth/identity.js";
import { merchantLanding } from "../auth/merchant-landing.js";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "./list-page.js";
import type { PlatformActor } from "../auth/platform-permissions.js";
import { recordPlatformAuditEvent } from "./platform-audit.service.js";
import {
  DEFAULT_PLAN_CODE,
  subscribeMerchantToDefaultPlan,
  TRIAL_PLAN_CODE,
} from "./entitlement.service.js";
import { priceForMonths } from "./entitlement/subscription-payments.js";
import { limitsFrom, switchesFrom } from "./entitlement/plans.js";
import { BY_AGREEMENT_PLAN } from "../../../shared/plans/limits.js";
import { assertStoreSlugNotReserved } from "./reserved-slugs.js";
import { createStoreFoundation } from "./store-bootstrap.service.js";
import { signalOutboxWork } from "../jobs/outbox-signal.js";
import { mailRegistrationDecision } from "./registration-mail.js";
import { domainEvents } from "../events/domain-events.js";
import { signupSurvey } from "./signup-survey.js";
import { STORE_SLUG_MESSAGE, STORE_SLUG_PATTERN } from "./store-slug.js";

const SELF_REGISTRATION_MODE_KEY = "merchant_self_registration_mode";

export async function selfRegistrationMode(): Promise<"auto" | "manual"> {
  const setting = await prisma.platformSetting.findUnique({
    where: { key: SELF_REGISTRATION_MODE_KEY },
  });
  return setting?.value === "manual" ? "manual" : "auto";
}

export async function setSelfRegistrationMode(actor: PlatformActor, body: Record<string, unknown>) {
  if (body.mode !== "auto" && body.mode !== "manual")
    throw new HttpError(422, "INVALID_INPUT", "mode يجب أن يكون auto أو manual.");
  const mode = body.mode;
  // 19-ب: the switch and its record commit together — this one flag decides
  // whether strangers become merchants unattended.
  await prisma.$transaction(async (tx) => {
    await tx.platformSetting.upsert({
      where: { key: SELF_REGISTRATION_MODE_KEY },
      create: { key: SELF_REGISTRATION_MODE_KEY, value: mode },
      update: { value: mode },
    });
    await recordPlatformAuditEvent(tx, {
      entityType: "registration_mode",
      entityLabel: "وضع تسجيل التجار",
      action: "registration_mode_changed",
      actor,
      metadata: { mode },
    });
  });
  return { mode };
}

/**
 * Public landing-page flow: merchant + subscription + first store in one
 * transaction.
 *
 * 19-ج: the HTTP edge asserts the seven fields are strings
 * (`registerMerchantSchema`) and stops there on purpose — every FORMAT rule
 * below owns a named code whose Arabic sentence the landing page shows verbatim,
 * and an empty box arrives as `""`, so it is these refusals a stranger actually
 * meets. The typeof branches stay for callers other than that route.
 */
export async function registerMerchantWithStore(input: {
  /** ق-501: the form does not ask for it; left out, it is the store's own name. */
  businessName?: unknown;
  email: unknown;
  password: unknown;
  storeName: unknown;
  storeSlug: unknown;
  ownerName: unknown;
  phone: unknown;
  businessType?: unknown;
  salesChannels?: unknown;
  monthlyOrders?: unknown;
}) {
  const { businessType, ...survey } = signupSurvey(input); // ع-14
  const trade = input.businessName ?? input.storeName;
  if (
    input.businessName !== undefined &&
    (typeof input.businessName !== "string" || input.businessName.trim().length < 2)
  ) {
    throw new HttpError(
      400,
      "INVALID_BUSINESS_NAME",
      "اسم النشاط يجب أن يتكون من حرفين على الأقل."
    );
  }
  if (
    typeof input.storeName !== "string" ||
    input.storeName.trim().length < 2 ||
    input.storeName.trim().length > 120
  ) {
    throw new HttpError(
      422,
      "INVALID_STORE_NAME",
      "اسم المتجر يجب أن يتكون من حرفين إلى 120 حرفاً."
    );
  }
  if (typeof input.storeSlug !== "string" || !STORE_SLUG_PATTERN.test(input.storeSlug)) {
    throw new HttpError(422, "INVALID_STORE_SLUG", STORE_SLUG_MESSAGE);
  }
  // 19-د: this endpoint is unauthenticated and self-approving by default, so it
  // is the door the hostname squat came through. Refused BEFORE any write, so
  // the name is not burned by a registration that then fails for another reason.
  assertStoreSlugNotReserved(input.storeSlug);
  const email = normalizeEmail(input.email);
  // P27-12 (ق-100) — and this is the form a stranger fills, so its errors have to
  // be the clearest of the three.
  const ownerName = normalizeOwnerName(input.ownerName);
  const phone = normalizeIraqiMobile(input.phone);
  await assertPhoneIsFree(phone);
  // Hashed first: the owner's address must cost the same time as any other (no fast refusal).
  const passwordHash = await createPasswordHash(input.password);
  const existingOwner = await prisma.platformOwner.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingOwner)
    throw new HttpError(409, "EMAIL_RESERVED_FOR_PLATFORM_OWNER", EMAIL_TAKEN_ON_PLATFORM);
  const mode = await selfRegistrationMode();
  const approved = mode === "auto";
  const slug = input.storeSlug;
  const storeName = input.storeName.trim();
  const businessName = String(trade).trim();

  const result = await prisma.$transaction(async (tx) => {
    const occupiedSlug = await tx.store.findUnique({ where: { slug }, select: { id: true } });
    if (occupiedSlug)
      throw new HttpError(409, "DUPLICATE_STORE_SLUG", "رابط المتجر مستخدم بالفعل.");
    const merchant = await tx.merchant.create({
      data: {
        email,
        passwordHash,
        businessName,
        approvalStatus: approved ? "approved" : "pending",
        ownerName,
        phone,
        phoneNormalized: phone,
        ...survey,
      },
      select: {
        id: true,
        email: true,
        businessName: true,
        approvalStatus: true,
        ownerName: true,
        phone: true,
      },
    });
    await subscribeMerchantToDefaultPlan(tx, merchant.id);
    const store = await createStoreFoundation(
      { merchantId: merchant.id, name: storeName, slug, defaultSubdomain: slug },
      tx
    );
    if (!approved) await tx.store.update({ where: { id: store.id }, data: { isActive: false } });
    // ع-14: the survey's business type prefills the market profile (ل-7's list).
    if (businessType) await tx.store.update({ where: { id: store.id }, data: { businessType } });
    return { merchant, store: { id: store.id, slug: store.slug, name: store.name } };
  });
  domainEvents.emit("merchant.registered", {
    merchantId: result.merchant.id,
    storeId: result.store.id,
    via: "self",
  });
  const { id: _storeId, ...store } = result.store;
  return { ...result, store, approvalStatus: approved ? "approved" : "pending", mode };
}

type SignUp = Parameters<typeof registerMerchantWithStore>[0];

/**
 * ق-501 — the sign-up form's answer. An approved merchant is let straight in: the route sets the
 * session made here, and he never types again what he has just typed. One who waits for the owner's
 * decision gets no session.
 */
export async function signUpMerchant(input: SignUp) {
  const made = await registerMerchantWithStore(input);
  if (made.approvalStatus !== "approved") return { answer: made, accessToken: null };
  const { storeId, path } = await merchantLanding(made.merchant.id);
  const accessToken = await createTypedSession("merchant", made.merchant.id, storeId);
  return { answer: { ...made, redirectTo: path }, accessToken };
}

/** The cursor's list kind. One per list, so a cursor cannot cross lists. */
const REGISTRATION_REQUESTS_KIND = "platform.registration-requests";
const REFUSED_REQUESTS_KIND = "platform.registration-refused";

// ق-167: `ownerName` and the normalised phone were WRITTEN by all three
// creation paths and read by nothing in the platform. You approve who
// sells cash-on-delivery under your name; a number to call is the
// minimum that decision needs.
const REQUEST = {
  id: true,
  email: true,
  ownerName: true,
  phoneNormalized: true,
  businessName: true,
  createdAt: true,
  signupChannels: true, // ع-14
  signupMonthlyOrders: true,
  stores: { select: { slug: true, name: true, businessType: true } },
} satisfies Prisma.MerchantSelect;

/**
 * D-18: every pending application, in one query. Self-registration is open to
 * the internet, so the size of this list is decided by whoever is signing up —
 * which is exactly the list that must not be unbounded. Oldest first: the
 * applicant who has been waiting longest is the one the queue exists for.
 */
async function pendingRequests(rawLimit?: unknown, rawCursor?: unknown) {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(REGISTRATION_REQUESTS_KIND, rawCursor);
  const rows = await prisma.merchant.findMany({
    where: { approvalStatus: "pending", ...keysetWhere("createdAt", "asc", cursor) },
    select: REQUEST,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: limit + 1,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(REGISTRATION_REQUESTS_KIND, last.createdAt, last.id)
  );
  return { requests: page, nextCursor };
}

/** ق-497: the refused ones, newest first: a refusal to take back is among the last. */
async function refusedRequests(rawLimit?: unknown, rawCursor?: unknown) {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(REFUSED_REQUESTS_KIND, rawCursor);
  const rows = await prisma.merchant.findMany({
    where: { approvalStatus: "rejected", ...keysetWhere("createdAt", "desc", cursor) },
    select: REQUEST,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(REFUSED_REQUESTS_KIND, last.createdAt, last.id)
  );
  const why = await refusalReasons(page.map((row) => row.id));
  return {
    requests: page.map((row) => ({ ...row, refusedFor: why.get(row.id) ?? null })),
    nextCursor,
  };
}

/** The reason of each one's last refusal, from the platform's log; none before ق-510. */
async function refusalReasons(merchantIds: string[]) {
  const refusals = await prisma.platformAuditEvent.findMany({
    where: {
      entityType: "merchant",
      entityId: { in: merchantIds },
      action: "registration_decided",
      metadata: { path: ["decision"], equals: "rejected" },
    },
    orderBy: { createdAt: "asc" },
    select: { entityId: true, metadata: true },
  });
  return new Map(
    refusals.map((event) => [
      event.entityId,
      (event.metadata as { reason?: string } | null)?.reason ?? null,
    ])
  );
}

export async function listRegistrationRequests(
  status: "pending" | "rejected",
  limit?: unknown,
  cursor?: unknown
) {
  return status === "rejected" ? refusedRequests(limit, cursor) : pendingRequests(limit, cursor);
}

/**
 * What each decision starts from and leaves. ق-497: a refusal is taken back to the queue, not
 * straight to an open store: opening it is the decision asked for again there.
 */
const DECISIONS = {
  approve: { from: "pending", to: "approved" },
  reject: { from: "pending", to: "rejected" },
  reopen: { from: "rejected", to: "pending" },
} as const;

/** ق-510: he reads it in his mail, and the platform's team beside his name. */
function refusalReason(written = "") {
  const reason = written.trim();
  if (reason.length >= 3 && reason.length <= 300) return reason;
  throw new HttpError(
    422,
    "REFUSAL_REASON_REQUIRED",
    "اكتب سبب الرفض بين 3 و300 حرف: يصل إلى التاجر كما هو."
  );
}

export async function decideMerchantApproval(
  merchantId: string,
  actor: PlatformActor,
  { action, reason: written }: { action: keyof typeof DECISIONS; reason?: string }
) {
  const { from, to } = DECISIONS[action];
  const reason = action === "reject" ? refusalReason(written) : undefined;
  const merchant = await prisma.merchant.findUnique({
    where: { id: merchantId },
    select: { id: true, approvalStatus: true, businessName: true, email: true },
  });
  if (!merchant) throw new HttpError(404, "RESOURCE_NOT_FOUND", "التاجر غير موجود.");
  const alreadyDecided = new HttpError(
    409,
    "ALREADY_DECIDED",
    action === "reopen" ? "هذا الطلب ليس مرفوضاً." : "طلب هذا التاجر محسوم بالفعل."
  );
  if (merchant.approvalStatus !== from) throw alreadyDecided;
  const isActive = action === "approve";
  await prisma.$transaction(async (tx) => {
    // Guarded on where it starts INSIDE the transaction: the read above is only a friendly early
    // answer. Two operators deciding at once both passed it and both wrote, leaving two
    // contradictory `registration_decided` rows with whichever landed last as the truth.
    const decided = await tx.merchant.updateMany({
      where: { id: merchantId, approvalStatus: from },
      data: { approvalStatus: to, isActive },
    });
    if (decided.count !== 1) throw alreadyDecided;
    await tx.store.updateMany({ where: { merchantId }, data: { isActive } });
    // 19-ب: the decision and its record commit together.
    await recordPlatformAuditEvent(tx, {
      entityType: "merchant",
      entityId: merchantId,
      entityLabel: merchant.businessName || merchant.email,
      action: "registration_decided",
      actor,
      metadata: { decision: to, ...(reason ? { reason } : {}) },
    });
    if (action !== "reopen") await mailRegistrationDecision(tx, merchant, reason);
  });
  signalOutboxWork();
  return { merchantId, approvalStatus: to };
}

/**
 * Public, secret-free plan listing for the marketing site pricing section.
 *
 * Two flags travel with each plan so the landing page never has to guess from
 * array position:
 *   - `isRecommended` — the owner's own «توصية المنصة» pick (at most one, see
 *     entitlement.service.ts). The page shows no badge when nobody is picked.
 *   - `isDefault` — the plan `subscribeMerchantToDefaultPlan` actually assigns
 *     at registration, read from DEFAULT_PLAN_CODE rather than inferred from
 *     `plans[0]`, so re-sorting the grid can never mislabel the signup CTA.
 */
export async function publicPlans() {
  const plans = await prisma.plan.findMany({
    where: { isActive: true, isListed: true },
    orderBy: { sortOrder: "asc" },
    select: {
      code: true,
      name: true,
      monthlyPriceIqd: true,
      commissionBps: true,
      isRecommended: true,
      annualMonthsFree: true,
      features: { select: { featureCode: true, limitValue: true } },
    },
  });
  const said = plans.map(({ features, ...plan }) => {
    const limits = Object.fromEntries(features.map((row) => [row.featureCode, row.limitValue]));
    return { ...plan, limits: { ...limits, ...limitsFrom(limits) } };
  });
  const offered = said.map((plan) => ({
    code: plan.code,
    name: plan.name,
    monthlyPriceIqd: plan.monthlyPriceIqd,
    commissionPercent: plan.commissionBps / 100,
    // ق-288: the year at once — twelve months less the plan's free ones.
    annualPriceIqd: priceForMonths(plan, 12),
    annualMonthsFree: plan.annualMonthsFree,
    isRecommended: plan.isRecommended,
    isDefault: plan.code === DEFAULT_PLAN_CODE,
    // ل-13: what each plan opens — the comparison greys the rest.
    switches: switchesFrom(plan.limits),
    limits: plan.limits,
    // ق-558: its price and its numbers are agreed with the merchant; what is written is the least.
    byAgreement: plan.code === BY_AGREEMENT_PLAN,
  }));
  // ق-501: the plan of the free month `subscribeMerchantToDefaultPlan` starts him with; null while
  // it is not offered, when he starts on the default one.
  const trial = offered.find((plan) => plan.code === TRIAL_PLAN_CODE);
  return {
    plans: offered,
    trial: trial ? { planCode: trial.code, planName: trial.name } : null,
  };
}
