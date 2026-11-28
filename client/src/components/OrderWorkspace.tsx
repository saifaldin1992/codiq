/**
 * The orders workspace — split by job into ./order-workspace/*.tsx (review batch 7, ت-٢).
 * This file re-exports exactly what it exported before, so no importer changes.
 */
export type { OrderStatus } from "./order-workspace/shared";
export { OrderWorkspace } from "./order-workspace/workspace";
