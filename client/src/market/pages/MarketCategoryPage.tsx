/**
 * One category: where it sits, its sub-categories, the stores and brands selling in it, and its
 * products.
 */
import { StoreStrip } from "../components/StoreStrip";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { ChevronLeft, Grid2x2 } from "lucide-react";
import { marketGet, MarketApiError } from "../market-api";
import { ProductBrowser } from "../components/ProductBrowser";
import { MarketEmptyState } from "../MarketEmptyState";
import { LoadingLine } from "@/components/ui/loading-line";
import { MarketButtonLink } from "@/market/components/MarketButtonLink";
import { buttonLook } from "@/components/ui/button";

type CategoryPage = {
  category: { id: number; slug: string; name: string };
  parent: { slug: string; name: string } | null;
  children: { id: number; slug: string; name: string }[];
  stores: {
    slug: string;
    name: string;
    logoUrl: string | null;
    isBrand: boolean;
    products: number;
  }[];
};

export function MarketCategoryPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [page, setPage] = useState<CategoryPage | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    setPage(null);
    setMissing(false);
    marketGet<CategoryPage>(`/api/market/categories/${encodeURIComponent(slug)}`)
      .then(setPage)
      .catch((error) => setMissing(error instanceof MarketApiError && error.status === 404));
  }, [slug]);
  const base = useMemo(() => ({ category: slug }), [slug]);

  if (missing)
    return (
      <MarketEmptyState
        icon={Grid2x2}
        title="الفئة غير موجودة"
        action={
          <MarketButtonLink href="/categories">كل الفئات</MarketButtonLink>
        }
      />
    );
  if (!page)
    return (
      <LoadingLine className="py-10 text-center" />
    );

  return (
    <div className="space-y-5" data-testid="market-category-page">
      <nav
        className="flex items-center gap-1 text-xs text-codiq-text-muted"
        aria-label="المسار"
      >
        <Link href="/categories" className="font-semibold text-codiq-accent">
          الفئات
        </Link>
        {page.parent ? (
          <>
            <ChevronLeft className="h-3 w-3" />
            <Link href={`/c/${page.parent.slug}`} className="font-semibold text-codiq-accent">
              {page.parent.name}
            </Link>
          </>
        ) : null}
      </nav>
      <h1
        className="text-xl font-black text-codiq-text"
        data-testid="market-category-title"
      >
        {page.category.name}
      </h1>
      {page.children.length ? (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          {page.children.map((child) => (
            <Link
              key={child.id}
              href={`/c/${child.slug}`}
              className={buttonLook({ variant: "outline", size: "xs" })}
            >
              {child.name}
            </Link>
          ))}
        </div>
      ) : null}
      {page.stores.length ? (
        <StoreStrip title="متاجر هذا القسم" stores={page.stores} />
      ) : null}
      <ProductBrowser
        base={base}
        defaultSort="recommended"
        testId="market-category-products"
        emptyTitle="لا توجد منتجات في هذه الفئة بعد"
      />
    </div>
  );
}
