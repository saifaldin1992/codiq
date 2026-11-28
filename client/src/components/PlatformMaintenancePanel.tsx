/**
 * ق-250 (المرحلة 29-2) — the two tabs the owner's «الخدمات والإتاحة» screen
 * gained: scheduled maintenance and incidents.
 *
 *   الصيانة  a window with a Baghdad start and end, a sentence in Arabic (and
 *            one in English if wanted), and a scope. It starts and ends by
 *            itself; the owner only cancels early. Merchants it touches are
 *            mailed when it is scheduled and when it ends.
 *   الحوادث  said out loud while something is wrong: title, public message,
 *            what it affects, and whether it BLOCKS (closes the affected
 *            capabilities) or only tells. Four states forward to «resolved»;
 *            every step is an update that stays.
 *
 * The screen shows what the server resolves; it never decides.
 */
/**
 * Platform maintenance and incidents — split by job into ./platform-maintenance/*.tsx (review
 * batch 7, ت-٣).
 * This file re-exports exactly what it exported before, so no importer changes.
 */
export { MaintenanceTab } from "./platform-maintenance/windows";
export { IncidentsTab } from "./platform-maintenance/incidents";
