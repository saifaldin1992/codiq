/**
 * codiq menus pass A — merchant stores pages:
 * - list: every store with in-page status filters (replacing the old
 *   النشطة/المعلّقة/المؤرشفة sidebar entries);
 * - create: a dedicated creation form over the same POST /merchant/stores the
 *   switcher uses (session moves to the new store on success);
 * - manage: the active store card — rename (PATCH, name only), slug, relative
 *   public link /store/{slug} with a copy button. QR rendering is deferred
 *   (needs a generator library; the vector-only visual rule stays intact).
 */
/**
 * The merchant's stores — split by job into ./stores-manager/*.tsx (review batch 7, ت-٣).
 * This file re-exports exactly what it exported before, so no importer changes.
 */
export { StoresManager } from "./stores-manager/manager";
