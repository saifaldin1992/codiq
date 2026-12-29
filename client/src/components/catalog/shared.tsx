/**
 * The merchant's catalog — shared. Split verbatim from ProductCatalogManager.tsx (review batch
 * 7, ت-٥);
 * ProductCatalogManager.tsx re-exports what it always exported.
 */
import type { Spec } from "@shared/merchant/spec-kinds";
import type { AttributeGroup } from "@/components/AttributesEditor";
import type { ProductVariantRecord } from "@/components/variant-draft";
import { TextField } from "@/components/ui/field";
import { NumberField } from "@/components/ui/number-field";
import type { ProductPicture } from "@/lib/product-pictures";

export type Category = {
  id: string;
  name: string;
  parentCategoryId?: string | null;
  hidden?: boolean; // ق-535
  imageUrl?: string | null;
  _count?: { products: number };
};

export type Product = {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  priceIqd: number;
  compareAtPriceIqd?: number | null; // ق-530: the price before a discount
  stockQuantity: number;
  lowStockThreshold: number;
  isLowStock: boolean;
  requiresPrescription?: boolean;
  landingEnabled?: boolean; // م-1
  attributes?: AttributeGroup[];
  specs?: Spec[]; // ق-531
  seoTitle?: string | null;
  seoDescription?: string | null;
  isActive: boolean;
  /** ق-280: never published — no shopper has seen it. */
  isDraft?: boolean;
  category: { id: string; name: string } | null;
  brand?: { id: string; name: string } | null; // ك-3
  sale?: { percent: number; startsAt: string; endsAt: string } | null; // ك-4
  images: ProductPicture[];
  variants?: ProductVariantRecord[];
};

export type Mode = "list" | "add" | "categories" | "import-export";

/**
 * PG-6 (ق-74) — the catalog search is the SERVER's now.
 *
 * It used to load `?limit=100` and filter THAT array in the browser, so a
 * merchant with 3,000 products searching «قميص» was told «no results» for every
 * match from product 101 onward — and the command palette's own deep link
 * (`?q=<sku>`) landed on a page that filtered its own hit away. `q` goes to
 * `GET /merchant/stores/:slug/catalog/products`, which searches every LIVE
 * product in the store through `codiq_ar_normalize_v2` and hands back the
 * ranked page.
 *
 * The floor and the debounce are the command palette's, to the millisecond and
 * to the letter: two characters (below that a trigram index has no full trigram
 * to stand on, and the server's schema answers 400) and 250 ms. The message is
 * the palette's word for word — a merchant must not be told two different
 * things by two search boxes in one dashboard.
 */
export const MIN_SEARCH_LENGTH = 2;

export const SEARCH_DEBOUNCE_MS = 250;

export const SHORT_QUERY_MESSAGE = "أدخل حرفين على الأقل للبحث.";

/** The `?q=` the command palette deep-links with, read once at mount. */
export function seededQuery() {
  return typeof window === "undefined"
    ? ""
    : (new URLSearchParams(window.location.search).get("q")?.trim() ?? "");
}

export { apiErrorText as apiError, dashboardFetch as api } from "@/lib/dashboard-api";

export function Input({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const Field = props.type === "number" ? NumberField : TextField;
  return (
    <label className="block text-right">
      <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">{label}</span>
      <Field {...props} />
    </label>
  );
}
