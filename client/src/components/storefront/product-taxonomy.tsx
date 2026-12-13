/**
 * Above a product's name: its category (ق-200) and — ideas study ك-3 — its brand, each a link
 * to the catalog narrowed to it.
 */
import { Link } from "wouter";
import { t } from "@/i18n";

type Named = { id: string; name: string } | null | undefined;

const LINK = "text-sm font-bold text-[var(--storefront-accent)] hover:underline";

export function ProductTaxonomy({
  storeSlug,
  category,
  brand,
}: {
  storeSlug: string;
  category: Named;
  brand: Named;
}) {
  if (!category && !brand) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {category ? (
        <Link href={`/store/${storeSlug}/categories/${category.id}`} className={LINK}>
          {category.name}
        </Link>
      ) : null}
      {category && brand ? <span className="text-[var(--storefront-muted)]">·</span> : null}
      {brand ? (
        <Link
          href={`/store/${storeSlug}/products?brandId=${encodeURIComponent(brand.id)}`}
          aria-label={t("brands.storefront.link", { name: brand.name })}
          data-testid="product-brand-link"
          className={LINK}
        >
          {brand.name}
        </Link>
      ) : null}
    </p>
  );
}
