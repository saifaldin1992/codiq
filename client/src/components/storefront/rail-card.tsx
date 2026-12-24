/** One product on a product page's rail: its picture, its name, and what its card says it costs. */
import type { ReactNode } from "react";
import { Link } from "wouter";
import { t } from "@/i18n";
import { discountOf, formatIqd, priceLabel } from "@/lib/price-label";
import { storefrontApi, type RailProduct } from "@/lib/storefront-api";

export function RailCard(props: { slug: string; item: RailProduct; children?: ReactNode }) {
  const { slug, item } = props;
  const discount = discountOf(item);
  return (
    <Link
      href={`/store/${slug}/products/${item.productId}`}
      className="block h-full rounded-2xl border border-[var(--storefront-border)] bg-[var(--storefront-surface)] p-3 text-center transition hover:shadow-md"
    >
      <div className="grid aspect-square place-items-center overflow-hidden rounded-xl bg-[var(--storefront-accent-soft)]">
        {item.imageId ? (
          <img
            src={storefrontApi.imageUrl(slug, item.productId, item.imageId)}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : null}
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-bold text-[var(--storefront-text)]">
        {item.name}
      </p>
      <p
        data-testid="rail-price"
        className="mt-0.5 text-sm font-black tabular-nums text-[var(--storefront-accent)]"
      >
        {t("storefront.price", { amount: priceLabel(item) })}
      </p>
      {discount ? (
        <p
          data-testid="rail-before-price"
          className="text-xs font-semibold tabular-nums text-[var(--storefront-muted)] line-through"
        >
          {formatIqd.format(discount.beforeIqd)}
        </p>
      ) : null}
      {props.children}
    </Link>
  );
}
