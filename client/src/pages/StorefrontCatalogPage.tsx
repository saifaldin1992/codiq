/**
 * ق-203 — the catalog: `/products` (all, a search, a rail's «عرض الكل») and
 * `/categories/:id` (a category, its children rolled up server-side). The
 * query, the category and the sort live in the URL, so a header search has
 * somewhere to send the shopper, a category can be linked and shared, and
 * the browser's Back does what he expects.
 */
import { t } from "@/i18n";
import { arStorefront } from "@/i18n/ar-storefront";
import { Crumbs } from "@/components/storefront/crumbs";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { ArrowRight, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { usePageName } from "@/hooks/usePageName";
import { useStorefront } from "@/components/StorefrontProvider";
import { ProductGrid } from "@/components/storefront/product-grid";
import { BrandChips, SubcategoryChips } from "@/components/storefront/catalog-chips";
import { EmptyState, ErrorState, LoadingState } from "@/components/StorefrontStates";
import { buildCategoryTree, categoryPath } from "@/lib/category-tree";
import { errorMessage, ProductSort, StorefrontProduct, storefrontApi } from "@/lib/storefront-api";

const NO_PRODUCTS = "لم يضف هذا المتجر منتجات فعالة بعد.";
const SORT_LABELS: Record<Exclude<ProductSort, "pinned">, string> = {
  store: arStorefront["storefront.storeOrder"], // ق-536
  newest: "الأحدث",
  best_selling: "الأكثر مبيعاً",
  top_rated: "الأعلى تقييماً",
};

function readSort(raw: string | null): ProductSort {
  return raw === "best_selling" || raw === "top_rated" || raw === "newest" ? raw : "store";
}

export default function StorefrontCatalogPage() {
  const { storeSlug, categoryId: routeCategoryId } = useParams<{
    storeSlug: string;
    categoryId?: string;
  }>();
  const [, navigate] = useLocation();
  const { categories } = useStorefront();
  // The URL is the state, read through `useSearch()`. wouter's `location` is the PATH only,
  // so a memo keyed on it never saw `?q=…` or `?sort=…` change: a search typed on this page
  // changed the address bar and not the products — filters only worked on a fresh load.
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const query = params.get("q")?.trim() ?? "";
  const sort = readSort(params.get("sort"));
  const categoryId = routeCategoryId ?? params.get("categoryId") ?? "";
  const brandId = params.get("brandId") ?? ""; // ك-3
  const [products, setProducts] = useState<StorefrontProduct[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queryDraft, setQueryDraft] = useState(query);
  useEffect(() => {
    setQueryDraft(query);
  }, [query]);

  const tree = useMemo(() => buildCategoryTree(categories), [categories]);
  const crumbs = useMemo(
    () => categoryPath(categories, categoryId || null),
    [categories, categoryId]
  );
  const current = crumbs[crumbs.length - 1] ?? null;
  const children = useMemo(() => {
    const find = (nodes: typeof tree): typeof tree => {
      for (const node of nodes) {
        if (node.category.id === categoryId) return node.children;
        const deeper = find(node.children);
        if (deeper.length) return deeper;
      }
      return [];
    };
    return categoryId ? find(tree) : tree;
  }, [tree, categoryId]);

  const beginRequest = useLatestRequest();
  const load = useCallback(
    async (next?: string | null, append = false) => {
      const isCurrent = beginRequest();
      try {
        append ? setMoreLoading(true) : setLoading(true);
        if (!append) setProducts([]); // ق-483: a failed «more» keeps the list, a new list does not
        setError(null);
        const data = await storefrontApi.listProducts(
          storeSlug,
          {
            categoryId: categoryId || undefined,
            query: query || undefined,
            sort,
            brandId: brandId || undefined,
          },
          next
        );
        if (!isCurrent()) return;
        setProducts((previous) =>
          append
            ? [
                ...previous,
                ...data.products.filter(
                  (product) => !previous.some((item) => item.id === product.id)
                ),
              ]
            : data.products
        );
        setCursor(data.nextCursor);
      } catch (caught) {
        if (isCurrent()) setError(errorMessage(caught));
      } finally {
        if (isCurrent()) {
          setLoading(false);
          setMoreLoading(false);
        }
      }
    },
    [beginRequest, storeSlug, categoryId, query, sort, brandId]
  );
  useEffect(() => {
    void load();
  }, [load]);

  function go(next: { q?: string; sort?: ProductSort; categoryId?: string; brandId?: string }) {
    const search = new URLSearchParams();
    const q = next.q ?? query;
    const s = next.sort ?? sort;
    const brand = next.brandId ?? brandId;
    if (q) search.set("q", q);
    if (s !== "store") search.set("sort", s);
    if (brand) search.set("brandId", brand);
    const category = next.categoryId ?? categoryId;
    const base = category
      ? `/store/${storeSlug}/categories/${category}`
      : `/store/${storeSlug}/products`;
    const suffix = search.toString();
    navigate(`${base}${suffix ? `?${suffix}` : ""}`);
  }
  function submitSearch(event: FormEvent) {
    event.preventDefault();
    go({ q: queryDraft.trim(), categoryId: "" });
  }
  // ق-535: a category the merchant hid, or one that is gone; not said before the tree is read.
  const gone = Boolean(categoryId && categories.length && !current);
  const place = gone ? t("storefront.categoryGone") : (current?.name ?? t("storefront.all"));
  const title = query ? `نتائج البحث عن «${query}»` : place;
  usePageName(title);
  const hasFilters = Boolean(query || categoryId || brandId || sort !== "store");

  return (
    <section className="space-y-6">
      <Crumbs storeSlug={storeSlug} categories={crumbs} currentId={current?.id} />
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <h1 className="text-2xl font-black tracking-tight text-[var(--storefront-text)] sm:text-3xl">
          {title}
        </h1>
        <label className="flex items-center gap-2 text-sm text-[var(--storefront-muted)]">
          ترتيب حسب
          <select
            value={sort}
            onChange={(event) => go({ sort: readSort(event.target.value) })}
            aria-label="ترتيب المنتجات"
            className="h-10 rounded-xl border border-[var(--storefront-border)] bg-[var(--storefront-surface)] px-3 text-sm font-bold text-[var(--storefront-text)] outline-none focus:border-[var(--storefront-accent)]"
          >
            {(Object.keys(SORT_LABELS) as (keyof typeof SORT_LABELS)[]).map((key) => (
              <option key={key} value={key}>
                {SORT_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <SubcategoryChips storeSlug={storeSlug} nodes={children} />
      <BrandChips storeSlug={storeSlug} selected={brandId} onSelect={(id) => go({ brandId: id })} />
      <div className="flex flex-col gap-3 rounded-[22px] border border-[var(--storefront-border)] bg-[var(--storefront-surface)] p-3 sm:flex-row sm:items-center">
        <form onSubmit={submitSearch} role="search" className="relative flex-1">
          <label className="sr-only" htmlFor="catalog-search">
            تصفية المنتجات بالاسم أو الوصف
          </label>
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--storefront-muted)]" />
          <input
            id="catalog-search"
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="ابحث باسم المنتج أو وصفه"
            className="h-11 w-full rounded-xl border border-[var(--storefront-border)] bg-[var(--storefront-canvas)] pr-10 pl-3 text-sm outline-none focus:border-[var(--storefront-accent)]"
          />
          <button type="submit" className="sr-only">
            بحث
          </button>
        </form>
        {hasFilters ? (
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => {
              setQueryDraft("");
              navigate(`/store/${storeSlug}/products`);
            }}
          >
            <X className="ml-1 h-4 w-4" />
            مسح عوامل التصفية
          </Button>
        ) : null}
      </div>
      {loading ? (
        <LoadingState label="جارٍ تحميل المنتجات…" />
      ) : error && !products.length ? (
        <ErrorState message={error} retry={() => void load()} />
      ) : !products.length ? (
        <EmptyState
          title={hasFilters ? "لا توجد نتائج مطابقة" : "لا توجد منتجات متاحة"}
          detail={hasFilters ? "جرّب عبارة بحث أو تصنيفاً مختلفاً." : NO_PRODUCTS}
          action={{ label: "العودة إلى الرئيسية", onClick: () => navigate(`/store/${storeSlug}`) }}
        />
      ) : (
        <>
          <ProductGrid slug={storeSlug} products={products} />
          <Notice tone="danger">{error}</Notice>
          <LoadMoreButton
            cursor={cursor}
            busy={moreLoading}
            onLoad={(after) => void load(after, true)}
            tone="storefront"
          />
        </>
      )}
      <Link
        href={`/store/${storeSlug}`}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--storefront-accent)] hover:underline"
      >
        <ArrowRight className="h-4 w-4" />
        العودة إلى الرئيسية
      </Link>
    </section>
  );
}
