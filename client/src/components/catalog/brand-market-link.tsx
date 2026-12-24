/**
 * Ideas study ك-3 — under each of the store's brands: the platform's brand it is linked to (its
 * page in the market gathers this store's products under it), or the one named like it to link
 * in one tap, or a search through the platform's list.
 */
import { useEffect, useState } from "react";
import { Link2, Search } from "lucide-react";
import { boxLook } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { failureText } from "@/lib/dashboard-api";
import { searchPlatformBrands, type PlatformBrandRef, type StoreBrand } from "@/lib/store-brands";

type Link = (platformBrandId: string | null, done: string) => Promise<boolean>;

function BrandLogo({ brand }: { brand: PlatformBrandRef }) {
  return brand.logoUrl ? (
    <img loading="lazy" src={brand.logoUrl} alt="" className="h-5 w-5 rounded object-contain" />
  ) : (
    <Link2 className="h-4 w-4" />
  );
}

/** The search box: a few letters, then a tap on the brand. */
function BrandSearch({ storeBase, link }: { storeBase: string; link: Link }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PlatformBrandRef[] | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  useEffect(() => {
    if (!q.trim()) return setFound(null);
    const timer = setTimeout(() => {
      searchPlatformBrands(storeBase, q.trim())
        .then((brands) => (setFound(brands), setWhy(null)))
        .catch((error) => (setFound(null), setWhy(failureText(error))));
    }, 250);
    return () => clearTimeout(timer);
  }, [q, storeBase]);
  return (
    <div className="mt-2 space-y-2">
      <label
        className={`${boxLook} flex items-center gap-2 rounded-xl border border-codiq-border-strong px-3 py-1.5`}
      >
        <Search className="h-3.5 w-3.5 text-codiq-text-muted" />
        <input
          data-testid="platform-brand-search"
          aria-label={t("platformBrands.link.search")}
          placeholder={t("platformBrands.link.search")}
          value={q}
          onChange={(event) => setQ(event.target.value)}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
      </label>
      <Notice tone="danger">{why}</Notice>
      {found && !found.length ? (
        <p className="text-xs text-codiq-text-muted">{t("platformBrands.link.none")}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {(found ?? []).map((brand) => (
          <Button
            key={brand.id}
            size="sm"
            variant="outline"
            data-testid={`platform-brand-pick-${brand.slug}`}
            className="gap-1.5"
            onClick={() => void link(brand.id, t("platformBrands.link.done"))}
          >
            <BrandLogo brand={brand} />
            {brand.name}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function BrandMarketLink({
  brand,
  storeBase,
  link,
}: {
  brand: StoreBrand;
  storeBase: string;
  link: Link;
}) {
  const [searching, setSearching] = useState(false);
  const linked = brand.platformBrand;
  if (linked)
    return (
      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-codiq-success">
        <BrandLogo brand={linked} />
        <span data-testid="brand-market-linked">
          {t("platformBrands.link.linked", { name: linked.name })}
        </span>
        <Button
          variant="text"
          type="button"
          className="underline text-codiq-text-muted"
          onClick={() => void link(null, t("platformBrands.link.undone"))}
        >
          {t("platformBrands.link.unlink")}
        </Button>
      </p>
    );
  if (brand.suggestion)
    return (
      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-codiq-accent">
        <BrandLogo brand={brand.suggestion} />
        {t("platformBrands.link.suggest", { name: brand.suggestion.name })}
        <Button
          size="sm"
          data-testid="brand-market-accept"
          className="h-7 px-2 text-xs"
          onClick={() => void link(brand.suggestion!.id, t("platformBrands.link.done"))}
        >
          {t("platformBrands.link.accept")}
        </Button>
      </p>
    );
  return searching ? (
    <BrandSearch storeBase={storeBase} link={link} />
  ) : (
    <Button
      variant="text"
      type="button"
      data-testid="brand-market-choose"
      className="mt-1"
      onClick={() => setSearching(true)}
    >
      {t("platformBrands.link.choose")}
    </Button>
  );
}
