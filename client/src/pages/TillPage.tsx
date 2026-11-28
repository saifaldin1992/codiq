/**
 * الكاشير (ق-132, ق-135) — the till: a FULL-SCREEN counter surface, deliberately
 * OUTSIDE the dashboard shell. A cashier with a queue does not navigate; the
 * three things he touches are reachable without a mouse:
 *
 *   1. the scan/search box — autofocused, refocused after every action; a
 *      barcode scanner types a SKU and sends Enter,
 *   2. the cart — steppers, an optional discount, the TOTAL in large type,
 *   3. «حصّل» — F2 or Ctrl+Enter, a compact cash panel, done.
 *
 * IDEMPOTENCY IS THE TILL'S JOB. `ticketId` is minted ONCE when the payment
 * panel opens and survives network failures — retrying reuses the SAME id,
 * which is what makes the server's replay path safe. Any cart or discount edit
 * discards it: an edited sale is a different sale.
 *
 * OUT-OF-STOCK STAYS SELLABLE. The unit already left the shelf and the cash is
 * in the drawer; the server clamps the decrement and records the shortfall.
 * Refusing at the till is the one thing this screen must never do.
 */
/**
 * The till — split by job into ./till/*.tsx (review batch 8, ت-١).
 * This file re-exports exactly what it exported before, so no importer changes.
 */
export { default } from "./till/page";
