/**
 * Ideas study ل-10 — the merchant catalog list's filters as one Prisma fragment: low stock, one
 * category, and where the product stands with the shop — live, a draft never published, or
 * hidden after it was published. The same three states the product card's chip names (ق-280).
 */
import type { Prisma } from "@prisma/client";

export const PRODUCT_LIST_STATUSES = ["active", "draft", "hidden"] as const;
type ProductListStatus = (typeof PRODUCT_LIST_STATUSES)[number];

export type ProductListFilter = {
  lowStockOnly?: boolean;
  categoryId?: string;
  status?: ProductListStatus;
};

const STATUS_WHERE: Record<ProductListStatus, Prisma.ProductWhereInput> = {
  active: { isActive: true },
  draft: { isActive: false, publishedAt: null },
  hidden: { isActive: false, publishedAt: { not: null } },
};

export function productListWhere(filter: ProductListFilter): Prisma.ProductWhereInput {
  // Phase 20A: a product is low-stock when ANY of its live variants is.
  const lowStock = { variants: { some: { isLowStock: true, deletedAt: null } } };
  return {
    ...(filter.lowStockOnly ? lowStock : {}),
    ...(filter.categoryId ? { categoryId: filter.categoryId } : {}),
    ...(filter.status ? STATUS_WHERE[filter.status] : {}),
  };
}
