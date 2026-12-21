/**
 * Ideas study ك-3 — a brand's page in the market (/brand/<slug>): its logo and name, how many
 * stores carry it, and the products of every listed store that linked its own brand to it.
 */
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { LoaderCircle, Tags } from "lucide-react";
import { t } from "@/i18n";
import { marketGet, MarketApiError } from "../market-api";
import { ProductBrowser } from "../components/ProductBrowser";
import { MarketEmptyState } from "../MarketEmptyState";

type Brand = { slug: string; name: string; logoUrl: string | null; storeCount: number };

function BrandHeader({ brand }: { brand: Brand }) {
  return (
    <section className="flex items-center gap-4">
      {brand.logoUrl ? (
        <img
          loading="eager"
          src={brand.logoUrl}
          alt=""
          className="h-16 w-16 rounded-2xl border border-codiq-border bg-codiq-surface object-contain p-1"
        />
      ) : (
        <span className="grid h-16 w-16 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <Tags className="h-7 w-7" />
        </span>
      )}
      <div>
        <h1 className="text-xl font-black text-codiq-text">{brand.name}</h1>
        <p className="text-sm text-codiq-text-secondary">
          {t("platformBrands.market.stores", { count: brand.storeCount })}
        </p>
      </div>
    </section>
  );
}

export function MarketBrandPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [brand, setBrand] = useState<Brand | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    setBrand(null);
    setMissing(false);
    marketGet<{ brand: Brand }>(`/api/market/brands/${encodeURIComponent(slug)}`)
      .then((payload) => setBrand(payload.brand))
      .catch((error) => setMissing(error instanceof MarketApiError && error.status === 404));
  }, [slug]);
  const base = useMemo(() => ({ brand: slug }), [slug]);
  if (missing)
    return (
      <MarketEmptyState
        icon={Tags}
        title={t("platformBrands.market.missing")}
        action={
          <Link
            href="/"
            className="rounded-full bg-codiq-accent px-5 py-2.5 text-sm font-bold text-codiq-surface"
          >
            {t("platformBrands.market.home")}
          </Link>
        }
      />
    );
  if (!brand)
    return (
      <p className="py-10 text-center text-sm text-codiq-text-muted">
        <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" />{" "}
        {t("platformBrands.market.loading")}
      </p>
    );
  return (
    <div className="space-y-5" data-testid="market-brand-page">
      <BrandHeader brand={brand} />
      <ProductBrowser
        base={base}
        defaultSort="recommended"
        testId="market-brand-products"
        emptyTitle={t("platformBrands.market.empty")}
      />
    </div>
  );
}
