/**
 * D-39 — every operational retention window the platform has, in ONE module.
 *
 * The register's complaint was not «no cleanup job», it was «no NUMBER anyone
 * can find»: six background timers run in the worker and not one of them
 * purges an operational table, so `storefront_rate_limits`, five session
 * tables, `notification_outbox`, abandoned guest carts and `checkout_requests`
 * grow forever — unbounded storage, bloated indexes, a gradual
 * slowdown nobody can point at a cause for.
 *
 * So the windows live here and NOWHERE else. `retention-job.ts` reads them;
 * the tests read them; changing «90 days» to «120 days» is one edit on one
 * line, and it is the edit a reviewer can see. A number copied into a job file
 * is a number that drifts from the one in the plan.
 *
 * Owner decision 7 (phase-20 blueprint, 2026-09-03) set the opening numbers.
 * They are deliberately generous — the cost of keeping an operational row a
 * month too long is disk; the cost of deleting it a day too early is a
 * merchant asking «where did my notification log go».
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Every window, in days. The key names the ROW STATE being retired, not the
 * table, because two of these tables have two windows.
 */
export const RETENTION_DAYS = {
  /**
   * `storefront_rate_limits`, counted from `updated_at` — the window is minutes long; a week is
   * already a hundredfold safety margin.
   */
  storefrontRateLimits: 7,
  /**
   * Market email-confirmation links, counted from `created_at`. A link lives 48 hours; a month
   * keeps «why did my link not work» answerable.
   */
  shopperEmailConfirmations: 30,
  /** ق-417: changes of sign-in address, counted from `created_at`; one lives a day. */
  emailChangeRequests: 30,
  /**
   * Revoked or expired rows in ALL SIX session tables, counted from whichever of `revoked_at` /
   * `expires_at` came due.
   */
  sessions: 30,
  /** `notification_outbox` rows that reached `sent` or `skipped`, counted from `updated_at`. */
  notificationOutboxSettled: 90,
  /**
   * `notification_outbox` rows that reached `dead_letter`. A failure is evidence, so it is kept
   * four times longer than a success.
   */
  notificationOutboxDeadLetter: 365,
  /** Guest carts, counted from the moment they EXPIRED (`expires_at`), not from creation. */
  guestCarts: 30,
  /**
   * `checkout_requests` — the idempotency ledger, counted from `created_at`. A replayed key older
   * than this mints a second order, which is why the window is not short.
   */
  checkoutRequests: 90,
  /**
   * ق-327 `web_vital_samples`, counted from `recorded_at`. The owner reads at most 90 days back;
   * a sample past that is a number nobody can see.
   */
  webVitals: 90,
  /**
   * ق-420 `order_prescriptions` and their pictures, counted from the day the order ENDED
   * (completed, returned, cancelled or rejected). The owner's plan: one year.
   */
  prescriptionImages: 365,
  /** Pictures on a support ticket, counted from the day it was closed. The words stay. */
  ticketAttachments: 365,
  /** `market_contact_messages` that were answered, counted from `handled_at`. */
  contactMessagesHandled: 365,
  /**
   * The number and the words in `order_whatsapp_sends`, and the number in
   * `customer_reliability_lookups`: the columns are EMPTIED, the record of who did it stays.
   */
  phonesInRecords: 365,
  /** `password_reset_tokens`, counted from `created_at`. A link lives an hour. */
  passwordResetTokens: 30,
  /** ق-515 `phone_codes`, counted from `created_at`. A code lives ten minutes. */
  phoneCodes: 30,
  /** ق-515 `verified_devices`, counted from the last order: as long as its cookie. */
  verifiedDevices: 365,
  /** ق-527 `platform_known_devices`, counted from the last sign-in: as long as its cookie. */
  platformDevices: 365,
  /**
   * ق-527, ق-529: the owner's monitoring (faults, backups, what he was told) and the wrong
   * sign-ins to the dashboards.
   */
  platformWatch: 90,
  /**
   * `store_visits_daily` and `product_views_daily`, counted from their day. A report reaches back
   * a year at most (ق-548); the month over it is so the same month last year is still whole.
   */
  dailyVisits: 400,
  /** `market_reel_views`: who saw a reel today, so he counts once. The reel holds its total. */
  reelViews: 30,
  /** `market_search_terms`: «الأكثر بحثاً» reads a week. */
  searchTerms: 90,
  /** `shopper_marketing_pushes`: an offer is counted against his week. */
  offerPushes: 30,
  /**
   * `checkout_tokens`, counted from `created_at`: the partner app's payment links. A link lives
   * minutes; the payment itself is in `market_payments`, which stays.
   */
  paymentLinks: 365,
} as const;

/** The instant a row of `window` age becomes eligible, given the sweep's `now`. */
export function retentionCutoff(now: Date, days: number): Date {
  return new Date(now.valueOf() - days * DAY_MS);
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * THE TABLES THIS JOB MUST NEVER TOUCH — read this before adding a sweep.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * If you are here to add a window for one of these, the answer is no, and it is
 * not a tuning decision you can make in this file:
 *
 *   ledger_entries        — the money. Every commission, settlement and payout
 *                           balance is derived by replaying these rows; a
 *                           deleted entry is a wrong wallet, silently and
 *                           forever. `pnpm ledger:sign` exists because even the
 *                           SIGN of a new entry type is too dangerous to guess.
 *   platform_audit_events — «who did what on the platform». Append-only in the
 *                           database (`platform_audit_events_immutable`), and
 *                           its own model comment says «NO purge ever».
 *   store_audit_events    — the merchant's trash-bin trail. PG-2's restore path
 *                           is «revive ONLY what died in the SAME event», and
 *                           the soft-delete rows carry a RESTRICT foreign key
 *                           to these events precisely so they cannot be lost.
 *   order_status_events   — the order's history. It is what a merchant shows a
 *                           customer, and a courier dispute, when they disagree.
 *   inventory_movements   — the stock trail. D-48 went to the trouble of making
 *                           it survive a PURGED product (SET NULL + stamped
 *                           name/SKU snapshots) rather than let history die
 *                           with its subject; deleting it on a timer undoes
 *                           that work deliberately.
 *
 * One exception, and it is not a timer: a customer who deletes his account takes his NAME out of
 * the two that carry it (ق-420) — the row, its date and who did it stay.
 *
 * These five are ARCHIVED, never auto-deleted (owner decision 7). Archival is a
 * separate, exportable, reversible operation with a merchant-visible artefact —
 * not a DELETE on a six-hour timer. Growth here is a cold-storage question, and
 * the honest answer to «the audit table is big» is a partition or an export,
 * both of which keep the rows readable.
 */
export const NEVER_AUTO_DELETED = [
  "ledger_entries",
  "platform_audit_events",
  "store_audit_events",
  "order_status_events",
  "inventory_movements",
] as const;

/**
 * D-46 — how long an inventory reservation may pin stock while its order sits
 * untouched in `new` (owner decision 8).
 *
 * THE DATABASE HOLDS THE AUTHORITATIVE COPY. `inventory_reservations.expires_at`
 * is `NOT NULL DEFAULT now() + interval '72 hours'` (migration
 * 20260904100000_d46_reservation_expiry), stamped by Postgres for every writer
 * including raw SQL, and never named in a `data:` object — the same device the
 * schema already uses for `is_low_stock` and the `inventory_movements`
 * snapshots. A writer therefore CANNOT forget the clock, which is the whole
 * point: a reservation minted without one is D-46 quietly returning.
 *
 * This constant is the readable copy and the one the tests assert the column
 * default against, so the two cannot drift without CI saying so. Changing the
 * TTL means a new migration that alters the column default AND this line.
 */
export const RESERVATION_TTL_HOURS = 72;
