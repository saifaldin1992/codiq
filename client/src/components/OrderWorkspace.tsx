/**
 * The orders workspace — split by job into ./order-workspace/*.tsx (review batch 7, ت-٢).
 * This file re-exports exactly what it exported before, so no importer changes.
 */
import "@/i18n/for-order-screens";

export type { OrderStatus } from "./order-workspace/shared";
export { OrderWorkspace } from "./order-workspace/workspace";
