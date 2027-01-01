/**
 * ق-239, ق-574 — every scheduled job, and how long its turn is. Add one here: the clock is outside
 * the server (scheduler.ts), so nothing here holds a timer (`worker-timers.guard.mjs`).
 */
import {
  ABANDONED_CART_SCAN_INTERVAL_MS,
  scanAbandonedCarts,
} from "../notifications/abandoned-cart-scanner.js";
import {
  purgeExpiredSoftDeletes,
  TRASH_PURGE_INTERVAL_MS,
} from "../services/soft-delete/purge-job.js";
import {
  RETENTION_SWEEP_INTERVAL_MS,
  sweepOperationalRetention,
} from "../services/retention-job.js";
import {
  releaseExpiredReservations,
  RESERVATION_EXPIRY_INTERVAL_MS,
} from "../services/reservation-expiry-job.js";
import {
  MERCHANT_DIGEST_SCAN_INTERVAL_MS,
  scanMerchantDigests,
} from "../notifications/merchant-digest-scanner.js";
import {
  expireLapsedTrials,
  remindEndingTrials,
  TRIAL_EXPIRY_SCAN_INTERVAL_MS,
} from "../notifications/trial-expiry-scanner.js";
import { RESTOCK_SCAN_INTERVAL_MS, scanRestocks } from "../notifications/restock-scanner.js";
import { advanceBillingStates, BILLING_SCAN_INTERVAL_MS } from "../services/entitlement/billing.js";
import { queueNaturalUseMails } from "../services/entitlement/natural-use.js";
import { queueOrderLimitMails } from "../services/entitlement/order-limit.js";
import { queueTillMonthMails } from "../services/entitlement/till-month.js";
import { queueRenewalNotices } from "../services/entitlement/renewal-notice.js";
import { fitDuePlans } from "../services/plan-fit/due.js";
import { sweepIdleStores } from "../services/idle-stores/sweep.js";
import { tellMarketReady } from "../services/market-door.js";
import { HEALTH_WATCH_INTERVAL_MS, runHealthWatch } from "../services/platform-health.service.js";
import {
  MAINTENANCE_TICK_INTERVAL_MS,
  tickMaintenanceWindows,
} from "../services/maintenance.service.js";
import { scanUnreadMessages, UNREAD_MAIL_INTERVAL_MS } from "../modules/messaging/unread-mail.js";
import { dealStartJob } from "../modules/push-notifications/deal-start.js";
import { broadcastSweepJob } from "../modules/push-notifications/broadcast.js";
import { metaPurchasesSweepJob } from "../modules/meta-purchases/tell.js";
import { webhookSweepJob } from "../modules/store-webhooks/dispatch.js";
import { domainSweepJob } from "../modules/store-domains/service.js";
import { settleStoreDomains } from "../services/store-domain-pause.js";
import { ERASURE_REPLAY_INTERVAL_MS, erasureJob } from "../modules/customer-erasure/job.js";
import {
  freeUnclaimedNumbers,
  UNCLAIMED_SWEEP_INTERVAL_MS,
} from "../modules/customer-erasure/unclaimed.js";
import { lenderSweep } from "../modules/market-payments/payments/lender-sync.js";
import { partnerLinksSweep } from "../modules/market-partner/partner/complete.js";
import { paymentsCatchUp } from "../modules/market-payments/payments/after-order.js";
import { expireStalePayments } from "../modules/market-payments/payments/card.js";
import { recomputeMarketMetrics } from "../modules/market-stores/metrics.service.js";
import { recomputeProductStats } from "../modules/market-catalog/stats.service.js";
import { hideUnverifiedStores } from "../modules/store-identity/sweep.js";
import { answerInTime } from "../modules/store-identity/waiting.js";
import type { NotificationProvider } from "../notifications/notification-provider.js";
import type { ScheduledJob } from "./scheduler.js";

const HOUR_MS = 60 * 60 * 1000;

/** The turn of a job, unless its own setting says another. A value that is no number is none. */
function every(raw: string | undefined, otherwise: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : otherwise;
}

export const JOBS: readonly ScheduledJob[] = [
  // Phase 20B-2: only enqueues outbox rows; delivery stays with the loop below.
  {
    name: "abandoned-cart",
    everyMs: every(
      process.env.CODIQ_ABANDONED_CART_SCAN_INTERVAL_MS,
      ABANDONED_CART_SCAN_INTERVAL_MS
    ),
    run: () => scanAbandonedCarts(),
  },
  // CD-2: enqueues only; the marketing gate in the outbox worker decides whether each message may
  // go out.
  {
    name: "restock",
    everyMs: every(process.env.CODIQ_RESTOCK_SCAN_INTERVAL_MS, RESTOCK_SCAN_INTERVAL_MS),
    run: () => scanRestocks(),
  },
  // MD-3: once-per-store-per-day is enforced by the outbox unique key, not by this schedule — so a
  // missed or repeated pass changes nothing.
  {
    name: "merchant-digest",
    everyMs: every(
      process.env.CODIQ_MERCHANT_DIGEST_SCAN_INTERVAL_MS,
      MERCHANT_DIGEST_SCAN_INTERVAL_MS
    ),
    run: () => scanMerchantDigests(),
  },
  // ق-128: ends a lapsed free month by WRITING a free-plan row. Letting `ends_at`
  // merely pass would leave the merchant with no active subscription at all —
  // a dead dashboard and a dead checkout rather than a downgrade.
  {
    name: "trial-expiry",
    everyMs: every(process.env.CODIQ_TRIAL_EXPIRY_SCAN_INTERVAL_MS, TRIAL_EXPIRY_SCAN_INTERVAL_MS),
    run: async () => ({
      reminded: await remindEndingTrials(),
      expired: await expireLapsedTrials(),
      fitted: await fitDuePlans(), // ق-559
      idle: await sweepIdleStores(), // ق-562
    }),
  },
  // Phase 30 (ق-269): records late and held subscriptions. The hold itself is read from the clock,
  // so a missed pass delays only the record, never the hold or its lifting.
  {
    name: "subscription-billing",
    everyMs: every(process.env.CODIQ_BILLING_SCAN_INTERVAL_MS, BILLING_SCAN_INTERVAL_MS),
    run: async () => ({
      ...(await advanceBillingStates()),
      renewalNotices: await queueRenewalNotices(),
      orderLimitMails: await queueOrderLimitMails(),
      tillMonthMails: await queueTillMonthMails(),
      naturalUseMails: await queueNaturalUseMails(),
    }),
  },
  // ق-250: maintenance windows start and end on the CLOCK at read time; this job only
  // stamps the ones that ended and mails «it is over». A missed pass changes nothing.
  {
    name: "maintenance-windows",
    everyMs: every(process.env.CODIQ_MAINTENANCE_TICK_INTERVAL_MS, MAINTENANCE_TICK_INTERVAL_MS),
    run: () => tickMaintenanceWindows(),
  },
  // D-46: releases reservations older than 72 h whose order is still `new`, so an
  // abandoned COD order stops hiding stock from the storefront and the till.
  {
    name: "reservation-expiry",
    everyMs: every(
      process.env.CODIQ_RESERVATION_EXPIRY_INTERVAL_MS,
      RESERVATION_EXPIRY_INTERVAL_MS
    ),
    run: () => releaseExpiredReservations(),
  },
  // PG-2: each expired row is hard-deleted in its own transaction and a
  // foreign-key refusal is a recorded outcome, not a crash.
  {
    name: "trash-purger",
    everyMs: every(process.env.CODIQ_TRASH_PURGE_INTERVAL_MS, TRASH_PURGE_INTERVAL_MS),
    run: () => purgeExpiredSoftDeletes(),
  },
  // D-39: OPERATIONAL rows only — rate limits, dead sessions, settled
  // notifications, abandoned guest carts, spent idempotency keys. The audit and
  // ledger tables are never swept; `services/retention.ts` says why, at length.
  // Marketplace M1: the directory's scores, tiers and badges. Idempotent — a missed
  // or doubled pass only changes how fresh the numbers are.
  {
    name: "market-metrics",
    everyMs: every(process.env.CODIQ_MARKET_METRICS_INTERVAL_MS, HOUR_MS),
    run: async () => ({ ...(await recomputeMarketMetrics()), ...(await recomputeProductStats()) }),
  },
  // ل-6 (ق-289): a listed store unverified past its 30 days leaves the market; ق-434: a document
  // nobody looked at is closed in time. Idempotent.
  {
    name: "identity-sweep",
    everyMs: every(process.env.CODIQ_IDENTITY_SWEEP_INTERVAL_MS, HOUR_MS),
    run: async () => ({
      ...(await hideUnverifiedStores()),
      ...(await answerInTime()),
      ...(await tellMarketReady()), // ق-564: whichever way the ninth store came in
    }),
  },
  // Messaging (spec §٥): enqueues only; the outbox worker's operational caps still apply.
  {
    name: "message-unread",
    everyMs: every(process.env.CODIQ_UNREAD_MAIL_INTERVAL_MS, UNREAD_MAIL_INTERVAL_MS),
    run: () => scanUnreadMessages(),
  },
  // ق-322: «بدأ عرض الساعة» to followers who said yes to offers. Each call announces what is
  // running and arms a timer for each hour starting before the next call (deal-start.ts).
  {
    name: "deal-start-push",
    everyMs: 0, // every call: the timers it arms reach only as far as the next one
    run: () => dealStartJob(),
  },
  // ق-322: a store's broadcast the server did not get to send (restarted after taking it).
  { name: "push-broadcast-sweep", everyMs: 0, run: () => broadcastSweepJob() },
  // ق-331: webhook retries that are due, and the 30-day delivery log trimmed.
  { name: "webhook-delivery", everyMs: 0, run: () => webhookSweepJob() },
  // ق-570: what Meta has not taken yet of a store's orders, and rows past their thirty days.
  { name: "meta-purchases", everyMs: 0, run: () => metaPurchasesSweepJob() },
  // ق-334: connected domains still waiting for their records or their certificate.
  { name: "domain-check", everyMs: 0, run: () => domainSweepJob() },
  // ق-511: a domain whose plan no longer opens it, and one whose plan opens it again.
  { name: "domain-plan", everyMs: 0, run: () => settleStoreDomains() },
  // ق-550: card payments past their window — the order is cancelled, its stock back on the shelf.
  { name: "payments-expiry", everyMs: 0, run: () => expireStalePayments() },
  // ق-411: payments whose order ended unheard, and approved plans left without an order — before
  // the lender sweep, which carries what they owe.
  { name: "payments-catch-up", everyMs: 0, run: () => paymentsCatchUp() },
  // ق-348, ق-411: plans let go or returned here that the lender has not confirmed yet.
  { name: "lender-cancel", everyMs: 0, run: () => lenderSweep() },
  // ق-412: partner payments whose handling was cut off, finished with the order they had placed.
  { name: "partner-links", everyMs: 0, run: () => partnerLinksSweep() },
  // ق-420: what a deleted account still owes, and whoever an older copy brought back.
  { name: "erasure", everyMs: ERASURE_REPLAY_INTERVAL_MS, run: () => erasureJob() },
  // ق-518: a market number typed and never confirmed is free after seven days.
  {
    name: "unclaimed-numbers",
    everyMs: UNCLAIMED_SWEEP_INTERVAL_MS,
    run: () => freeUnclaimedNumbers(),
  },
  {
    name: "retention",
    everyMs: every(process.env.CODIQ_RETENTION_SWEEP_INTERVAL_MS, RETENTION_SWEEP_INTERVAL_MS),
    run: () => sweepOperationalRetention(),
  },
];

/**
 * ق-188: the only one that watches the others rather than doing work of its own, so it goes after
 * them. It cannot see this process dying: the watch outside does (deploy/cloudflare/src/watch.ts).
 */
export const healthWatch = (provider: NotificationProvider | null): ScheduledJob => ({
  name: "health-watch",
  everyMs: every(process.env.CODIQ_HEALTH_WATCH_INTERVAL_MS, HEALTH_WATCH_INTERVAL_MS),
  run: () => runHealthWatch(provider),
});
