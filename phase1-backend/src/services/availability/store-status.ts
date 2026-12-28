/**
 * Availability — store-status. Split verbatim from availability.service.ts
 * (review batch 4, ت-٨); availability.service.ts re-exports what it always exported.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { liveStoreWindow, maintenanceNoticesFor } from "../maintenance.service.js";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { recordPlatformAuditEvent } from "../platform-audit.service.js";
import { loadOpenIncidents } from "../incidents.service.js";
import {
  type StoreStatus,
  type DbClient,
  MERCHANT_STORE_STATUSES,
  STORE_STATUS_MESSAGE_MAX_LENGTH,
  CUSTOMER_MESSAGES,
} from "./states.js";
import { parseInstant } from "./overrides.js";
import { billingHoldForStore, merchantBilling } from "../entitlement/billing.js";
import { planOf } from "../entitlement/month-meter.js";
import { orderLimitNotice } from "../entitlement/order-limit.js";
import { tillMonth } from "../entitlement/till-month.js";
import { planFitNotice } from "../plan-fit/notice.js";
import { lowCreditNotice } from "../message-credit/view.js";
import { stoppingNotice } from "../entitlement/features-stopping.js";

// ─────────────────────────────────────────────────────────── store status
interface StoreStatusView {
  status: StoreStatus;
  message: string | null;
  maintenanceUntil: string | null;
  source?: EffectiveStoreState["source"];
}

/**
 * ق-250: the store's status as the CLOCK sees it. Three things can differ from the column:
 *   - `maintenance` whose «until» has passed → active (the merchant said until, and until came);
 *   - `active` / `paused` with a live store-scope window → maintenance, with the window's sentence
 *     and end;
 *   - anything else → the column, verbatim. Nothing here writes; the column is tidied by nobody and
 *     needs no tidying.
 */
interface EffectiveStoreState {
  status: StoreStatus;
  message: string | null;
  until: Date | null;
  source: "status" | "clock" | "window" | "billing";
}

export async function effectiveStoreState(
  store: {
    id: string;
    status: string;
    statusMessage: string | null;
    maintenanceUntil: Date | null;
  },
  now: Date = new Date(),
  client: DbClient = prisma
): Promise<EffectiveStoreState> {
  const status = store.status as StoreStatus;
  // ق-269: past the grace week, shoppers meet maintenance — the platform's word, never the
  // reason. Read before the merchant's own states so he cannot switch it off; a store the
  // platform suspended or he closed stays as it is.
  if (
    status !== "suspended" &&
    status !== "closed" &&
    (await billingHoldForStore(store.id, now, client))
  )
    return {
      status: "maintenance",
      message: CUSTOMER_MESSAGES.STORE_MAINTENANCE.ar,
      until: null,
      source: "billing",
    };
  if (
    status === "maintenance" &&
    store.maintenanceUntil &&
    store.maintenanceUntil.valueOf() <= now.valueOf()
  )
    return { status: "active", message: null, until: null, source: "clock" };
  if (status === "active" || status === "paused") {
    const window = await liveStoreWindow(store.id, now, client);
    if (window)
      return {
        status: "maintenance",
        message: window.messageAr,
        until: window.endsAt,
        source: "window",
      };
  }
  return { status, message: store.statusMessage, until: store.maintenanceUntil, source: "status" };
}

export async function storeStatus(
  storeId: string,
  client: DbClient = prisma
): Promise<StoreStatusView> {
  const store = await client.store.findUnique({
    where: { id: storeId },
    select: { id: true, status: true, statusMessage: true, maintenanceUntil: true },
  });
  if (!store) throw new HttpError(404, "STORE_NOT_FOUND", "المتجر المطلوب غير موجود.");
  const effective = await effectiveStoreState(store, new Date(), client);
  return {
    status: effective.status,
    message: effective.message,
    maintenanceUntil: effective.until?.toISOString() ?? null,
    source: effective.source,
  };
}

/**
 * The merchant's own switch: active / paused (browsing open, checkout closed —
 * the MD-1 vacation) / maintenance (closed to shoppers, the dashboard stays) /
 * closed. `suspended` is the platform's word and is refused here; a store the
 * platform suspended cannot be talked out of it from this door either.
 */
export async function setStoreStatusByMerchant(
  storeId: string,
  input: { status?: unknown; message?: unknown; maintenanceUntil?: unknown }
): Promise<StoreStatusView> {
  if (
    typeof input.status !== "string" ||
    !(MERCHANT_STORE_STATUSES as readonly string[]).includes(input.status)
  ) {
    throw new HttpError(
      422,
      "INVALID_STORE_STATUS",
      `حالة المتجر يجب أن تكون إحدى: ${MERCHANT_STORE_STATUSES.join("، ")}.`
    );
  }
  const status = input.status as StoreStatus;
  const message = parseStatusMessage(input.message);
  const until = parseInstant(input.maintenanceUntil, "maintenanceUntil");
  if (until && status !== "maintenance")
    throw new HttpError(
      422,
      "INVALID_STORE_STATUS",
      "موعد انتهاء الصيانة يُرسل مع حالة الصيانة فقط."
    );
  if (until && until <= new Date())
    throw new HttpError(422, "INVALID_STORE_STATUS", "موعد انتهاء الصيانة في المستقبل.");
  return prisma.$transaction(async (tx) => {
    const current = await tx.store.findUnique({ where: { id: storeId }, select: { status: true } });
    if (!current) throw new HttpError(404, "STORE_NOT_FOUND", "المتجر المطلوب غير موجود.");
    if (current.status === "suspended")
      throw new HttpError(409, "STORE_SUSPENDED", "المتجر موقوف من المنصّة — تواصل مع الدعم.");
    const data: Prisma.StoreUpdateManyMutationInput = {
      status,
      maintenanceUntil: status === "maintenance" ? until : null,
    };
    if (message !== undefined) {
      data.statusMessage = message;
      data.vacationMessage = message;
    }
    // Guarded: a platform suspension landing between the read above and this write must not be
    // overwritten by the merchant's «active», so the predicate re-checks it at the write.
    const written = await tx.store.updateMany({
      where: { id: storeId, status: { not: "suspended" } },
      data,
    });
    if (written.count !== 1)
      throw new HttpError(409, "STORE_SUSPENDED", "المتجر موقوف من المنصّة — تواصل مع الدعم.");
    const store = await tx.store.findUniqueOrThrow({
      where: { id: storeId },
      select: { status: true, statusMessage: true, maintenanceUntil: true },
    });
    return {
      status: store.status as StoreStatus,
      message: store.statusMessage,
      maintenanceUntil: store.maintenanceUntil?.toISOString() ?? null,
    };
  });
}

const BEFORE_SWITCH = {
  status: true,
  statusBeforeSuspension: true,
  vacationMessage: true,
  name: true,
  slug: true,
  merchant: { select: { isActive: true } },
} satisfies Prisma.StoreSelect;

/** What a lifted store goes back to; refused where the platform is not what stopped it. */
function liftedState(
  before: Prisma.StoreGetPayload<{ select: typeof BEFORE_SWITCH }>,
  message: string | null | undefined
) {
  // Owner decision 2026-11-22: «active» lifts the platform's OWN suspension and nothing else — a
  // store the merchant paused, closed or put in maintenance stays his decision.
  if (before.status !== "suspended")
    throw new HttpError(409, "STORE_NOT_SUSPENDED", "المتجر لم توقفه المنصّة — حالته قرار التاجر.");
  if (!before.merchant.isActive)
    throw new HttpError(
      409,
      "MERCHANT_STILL_SUSPENDED",
      "تاجر هذا المتجر موقوف — ارفع إيقاف التاجر من شاشة التجار."
    );
  return {
    status: before.statusBeforeSuspension ?? "active",
    statusMessage: message ?? before.vacationMessage,
  };
}

/**
 * The platform's switch: suspend a single store, or lift its suspension. Lifted, it is what it was
 * before (ق-416), its merchant's own message with it.
 */
export async function setStoreStatusByPlatform(
  actor: PlatformActor,
  storeId: string,
  input: { status?: unknown; message?: unknown }
): Promise<StoreStatusView> {
  if (input.status !== "suspended" && input.status !== "active")
    throw new HttpError(
      422,
      "INVALID_STORE_STATUS",
      "المنصّة توقف المتجر (suspended) أو تعيده (active)."
    );
  const status = input.status as StoreStatus;
  const message = parseStatusMessage(input.message);
  return prisma.$transaction(async (tx) => {
    const before = await tx.store.findUnique({
      where: { id: storeId },
      select: BEFORE_SWITCH,
    });
    if (!before) throw new HttpError(404, "STORE_NOT_FOUND", "المتجر المطلوب غير موجود.");
    const store = await tx.store.update({
      where: { id: storeId },
      data:
        status === "active"
          ? liftedState(before, message)
          : {
              status,
              suspendedWithMerchant: false,
              ...(message !== undefined ? { statusMessage: message } : {}),
            },
      select: { status: true, statusMessage: true, maintenanceUntil: true },
    });
    await recordPlatformAuditEvent(tx, {
      entityType: "store",
      entityId: storeId,
      entityLabel: `${before.name} (${before.slug})`,
      action: "store_status_changed",
      actor,
      metadata: { before: before.status, after: store.status, message: message ?? null },
    });
    return {
      status: store.status as StoreStatus,
      message: store.statusMessage,
      maintenanceUntil: store.maintenanceUntil?.toISOString() ?? null,
    };
  });
}

function parseStatusMessage(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > STORE_STATUS_MESSAGE_MAX_LENGTH)
    throw new HttpError(
      422,
      "INVALID_STORE_STATUS",
      `رسالة الحالة حتى ${STORE_STATUS_MESSAGE_MAX_LENGTH} حرف.`
    );
  return value.trim() || null;
}

/** What the shopper's shell reads — always present, so the client never guesses. */
interface PublicStoreAvailability {
  status: StoreStatus;
  message?: string;
  until?: string;
}

export function publicStoreAvailability(
  store: { status: string; statusMessage: string | null; maintenanceUntil: Date | null },
  now: Date = new Date()
): PublicStoreAvailability {
  // The clock effectiveStoreState reads: maintenance whose «until» has passed is over.
  const over = store.maintenanceUntil !== null && store.maintenanceUntil <= now;
  const status = (store.status === "maintenance" && over ? "active" : store.status) as StoreStatus;
  if (status === "maintenance")
    return {
      status,
      message: store.statusMessage?.trim() || CUSTOMER_MESSAGES.STORE_MAINTENANCE.ar,
      ...(store.maintenanceUntil ? { until: store.maintenanceUntil.toISOString() } : {}),
    };
  if (status === "paused")
    return {
      status,
      message:
        store.statusMessage?.trim() ||
        "المتجر في إجازة مؤقتة — يمكنك التصفّح، وسنستأنف استقبال الطلبات قريباً.",
    };
  return { status };
}

/**
 * ق-250: what the merchant's dashboard shows above everything — running and upcoming maintenance,
 * open incidents, a late payment, and a month nearly full.
 */
export async function merchantAvailabilityNotices(
  merchantId: string,
  storeId: string,
  /** The month's orders are counted over every store he has, so only who sees them all is told. */
  everyStore: boolean
) {
  const now = new Date();
  const [maintenance, incidents, billing, ...his] = await Promise.all([
    maintenanceNoticesFor({ merchantId, storeId }, now),
    loadOpenIncidents(),
    merchantBilling(merchantId),
    everyStore ? orderLimitNotice(merchantId, now) : null,
    everyStore ? planOf(merchantId, now) : null,
    everyStore ? lowCreditNotice(merchantId, now) : null,
    everyStore ? planFitNotice(merchantId, now) : null,
    everyStore ? tillMonth(merchantId, now) : null,
  ]);
  const [orderLimit, plan, messageCredit, planFit, tillSales] = his;
  return {
    // ق-504: null while the month has room for more orders.
    orderLimit,
    // ق-516: null while there are codes enough, or while nothing is sent.
    messageCredit,
    // ق-511: null unless a smaller plan leaves some features a day to stop on.
    featuresStopping: plan && stoppingNotice(plan.stopping, now),
    // ق-559: null while his plan has room for all he has.
    planFit,
    // ق-560: null while the till has more than twenty sales left in the month, or no limit.
    tillSales,
    // Phase 30: null while paid up; otherwise the banner says he is late or held (ق-269).
    billing: billing.state === "current" ? null : billing,
    maintenance: maintenance.map((window) => ({
      id: window.id,
      phase: window.phase,
      scope: window.scope,
      subject: window.subject,
      startsAt: window.startsAt,
      endsAt: window.endsAt,
      startsAtLocal: window.startsAtLocal,
      endsAtLocal: window.endsAtLocal,
      messageAr: window.messageAr,
      affects: window.affects,
    })),
    incidents: incidents.map((incident) => ({
      id: incident.id,
      status: incident.status,
      severity: incident.severity,
      title: incident.title,
      publicMessage: incident.publicMessage,
      affects: incident.affects,
      blocks: incident.blocks,
    })),
  };
}
