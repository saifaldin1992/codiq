/**
 * المرحلة 29 (ق-249) — «الخدمات والإتاحة»: the owner's control room, one screen
 * with three tabs because they are three jobs done by one person:
 *
 *   الخدمات   what the platform offers — every service and capability with the
 *             DEFAULT state the owner sets (available / coming soon / disabled /
 *             deprecated / retired). A switch here reaches every merchant.
 *   التجاوزات one store, one merchant, or the whole platform — a state with a
 *             written reason and an optional window. Revoked by stamping.
 *   الأعلام   rollout: a capability opened for one merchant, a plan, or a
 *             percentage before everyone. Never authorization.
 *
 * The screen shows what the server resolves; it never decides. Every write
 * lands as a platform audit row the owner can read months later.
 */
/**
 * Platform services and availability — split by job into ./platform-services/*.tsx (review batch
 * 7, ت-٣).
 * This file re-exports exactly what it exported before, so no importer changes.
 */
export {
  OwnerAvailability,
  OwnerMaintenance,
  PlatformServicesPanel,
} from "./platform-services/panel";
