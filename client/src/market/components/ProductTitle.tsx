/**
 * The product's name on its market page, with the favourite heart, and — ك-3 — its brand: a link
 * to the brand's page when the store linked it to the platform's brand, the plain name otherwise.
 */
import { Link } from "wouter";
import { ShownAgency } from "@/components/storefront/shown-agency";
import { t } from "@/i18n";
import { FavouriteHeart } from "./FavouriteButtons";
import type { MarketProductDetail } from "../market-products";

export function ProductTitle({ product }: { product: MarketProductDetail }) {
  const brand = product.brand;
  return (
    <div className="space-y-1">
      {brand?.slug ? (
        <Link
          href={`/brand/${encodeURIComponent(brand.slug)}`}
          data-testid="market-product-brand"
          className="text-xs font-bold text-codiq-accent"
        >
          {t("platformBrands.market.brand", { name: brand.name })}
        </Link>
      ) : brand ? (
        <p className="text-xs font-bold text-codiq-text-muted">
          {t("platformBrands.market.brand", { name: brand.name })}
        </p>
      ) : null}
      <ShownAgency agency={product.agency} />
      <div className="flex items-start justify-between gap-2">
        <h1
          className="text-lg font-black leading-7 text-codiq-text"
          data-testid="market-product-name"
        >
          {product.name}
        </h1>
        <FavouriteHeart productId={product.id} className="shrink-0" />
      </div>
    </div>
  );
}
