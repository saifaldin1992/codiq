/**
 * The storefront's front page as data: its sections (ق-199) and the orderings a product rail can
 * ask the catalog for (ق-200, ق-279). Split from storefront-api.ts, which re-exports them.
 */

/** ق-199: a front-page section the merchant switched on, in his order, under his title. */
type HomeSectionKey =
  | "banners"
  | "pinned" // ق-536
  | "categories"
  | "collections"
  | "newest"
  | "best_selling"
  | "banners_mid"
  | "top_rated"
  | "reviews";
export type HomeSection = { key: HomeSectionKey; enabled: boolean; title: string };

/** «store» is the merchant's own order (ق-536): what he pinned, then the newest. */
export type ProductSort = "store" | "pinned" | "newest" | "best_selling" | "top_rated";

/** What a product list asks the catalog for — a rail is a sort, a collection, or a category. */
export type ProductFilters = {
  categoryId?: string;
  query?: string;
  sort?: ProductSort;
  limit?: number;
  collectionId?: string;
  brandId?: string; // ك-3: one of the store's brands
};

/** ق-279 / م-7: the active hand-picked collections, in his order, with the menu switch. */
export type CollectionLinks = { collections: { id: string; title: string; showInMenu: boolean }[] };
