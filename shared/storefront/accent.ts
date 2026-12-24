/**
 * ق-453 (1), ق-482: the colour of a store that chose none. It is the stores' own, fixed: Codiq's
 * colour may change without it. client/src/theme-store.css draws every other shade beside it.
 *
 * Alone in this file: the storefront's first load reads it, and none of the looks in theme.ts.
 */
export const STORE_ACCENT = "#1e6fdb";
