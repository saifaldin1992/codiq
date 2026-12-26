/** ك-3 — a store's brand; the storefront's list adds how many of its products are on sale. */
import type { AgencyBadge } from "./brand-agency";

export type StoreBrandTag = {
  id: string;
  name: string;
  productCount?: number;
  agency?: AgencyBadge | null; // ق-538
};
