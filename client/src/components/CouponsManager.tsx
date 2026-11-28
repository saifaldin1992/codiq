/**
 * codiq phase 20B-1 — coupons management (D-08), page «الكوبونات» under «التسويق».
 * Guarded server-side by settings.manage.
 *
 * PG-2 CORRECTED THE HEADLINE OF THIS FILE. It used to read «there is NO delete
 * — a coupon is retired with the activation toggle because redemptions
 * reference it forever», and that is no longer true: a coupon is soft-deleted
 * into the trash bin, its code is freed the same instant (the unique index is
 * partial), and the redemption ledger is untouched either way. What survives of
 * the old sentence is the reason the row itself is never hard-deleted while a
 * redemption points at it — that is now enforced at PURGE time by the
 * foreign-key wall, and the row keeps its «محفوظ لسجلاتك» badge in the bin.
 *
 * The toggle stays, and it means something different: «إيقاف» keeps the coupon
 * in the list, «إزالة» moves it to the bin.
 */
/**
 * The store's coupons — split by job into ./coupons/*.tsx (review batch 7, ت-٣).
 * This file re-exports exactly what it exported before, so no importer changes.
 */
export { CouponsManager } from "./coupons/manager";
