/**
 * The merchant's catalog — manager. Split verbatim from ProductCatalogManager.tsx (review batch
 * 7, ت-٥);
 * ProductCatalogManager.tsx re-exports what it always exported.
 */
import { useState, useCallback, useRef, useEffect, useMemo } from "react";
// PG-2: `window.confirm` could not state a single consequence, could not carry
// a «تراجع», and could not answer a 409 without throwing the merchant back to
// square one. The shared sheet does all three (plan §4).
import { DeletionFlow, SaidLine, useDeletion } from "@/components/DeletionFlow";
import { ShieldAlert } from "lucide-react";
import { useListPrefs } from "@/lib/list-prefs";
import { fetchAllPages, fetchPage, refetchPages } from "@/lib/paged-list";
import { CatalogProductCard } from "./product-card";
import { VariantInventoryPanel } from "@/components/VariantManager";
import { ProductShareCard } from "@/components/ProductShareCard";
import { ReturnInspectionCard } from "@/components/ReturnInspectionCard";
import { ReturnInspectionHistory } from "@/components/ReturnInspectionHistory";
import { InventoryMovementsPanel } from "@/components/InventoryMovementsPanel";
import {
  type Mode,
  type Product,
  type Category,
  seededQuery,
  MIN_SEARCH_LENGTH,
  api,
  SEARCH_DEBOUNCE_MS,
} from "./shared";
import { CategoryManager } from "./categories";
import { CsvTransferPanel } from "./csv";
import { AddProductForm } from "./add-form";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { ProductListSection } from "./product-list";
import { NO_FILTERS, filtersQuery, type ProductField } from "./list-filters";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { t } from "@/i18n";
import { failureText } from "@/lib/dashboard-api";

const COPY_DETAIL =
  "النسخة تُحفظ كمسودّة غير منشورة، ومخزونها يبدأ من صفر، والصور لا تُنسخ في هذه النسخة الأولى.\nانشريها بنفسك بعد ضبط المخزون والسعر.";

export function ProductCatalogManager({ storeSlug, mode }: { storeSlug?: string; mode: Mode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lowStockRows, setLowStockRows] = useState<Product[]>([]);
  const shownFor = useRef({ query: "", count: 0 });
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // MD-4: the product being turned into a share image, or null.
  const [sharing, setSharing] = useState<Product | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [variantsOpen, setVariantsOpen] = useState<string | null>(null);
  // PG-2 cleanup: `mode.startsWith("categories")` returns <CategoryManager/> below, so this
  // component's OWN category form and list were unreachable long before this branch. They are
  // gone rather than converted — porting the delete sheet into dead code adds dead code.
  // MD-1: the unified search links here with `?q=<sku>`, so a product hit lands
  // on that product instead of on the top of an unfiltered catalog. Seeded once
  // at mount and editable afterwards.
  const [listFilter, setListFilter] = useState(seededQuery);
  // PG-6: what the SERVER was last asked for — `listFilter` debounced through
  // the floor. Seeded from the same deep link so the first load already carries
  // `q` and the palette's hit is never fetched twice.
  const [appliedQuery, setAppliedQuery] = useState(() => {
    const seed = seededQuery();
    return seed.length >= MIN_SEARCH_LENGTH ? seed : "";
  });
  const [searching, setSearching] = useState(false);
  // ل-10: the list's filters and how it shows (what each card carries, how many per page — 100,
  // the page this list always loaded, until the merchant picks another).
  const [filters, setFilters] = useState(NO_FILTERS);
  const prefs = useListPrefs<ProductField>("products", 100);
  // PG-2: the sheet is opened by setting a target; the undo bar survives until
  // the merchant dismisses it or acts again.
  const deletion = useDeletion();

  const base = storeSlug ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/catalog` : null;
  // PG-6: the search box belongs to the LIST screen. «الجرد» and the returns
  // queue read the same `products` array and have no search box of their own,
  // so a `?q=` left in the address bar must not narrow their haystack.
  const activeQuery = mode === "list" ? appliedQuery : "";
  const listQuery =
    mode === "list"
      ? `${activeQuery ? `&q=${encodeURIComponent(activeQuery)}` : ""}${filtersQuery(filters)}`
      : "";
  const listUrl = `/products?limit=${mode === "list" ? prefs.pageSize : 100}${listQuery}`;
  // Phase 20A-2: `quiet` refreshes in place (after variant mutations) without
  // swapping the whole workspace to the loading state.
  const refresh = useCallback(
    async (quiet = false) => {
      if (!base) return;
      if (!quiet) setLoading(true);
      try {
        // PG-6: `limit` is unchanged — the cap is on the ANSWER now, not on the
        // haystack the browser then filtered, so page 2 of the catalog no longer
        // hides its own matches.
        // Review batch 7, ت-٤: page one was all the list ever showed (no «تحميل المزيد»), and
        // «الجرد» built its low-stock alerts from that page — a store past a hundred products
        // was told «no alerts» while some ran out. The list follows the cursor now, a reload
        // keeps the pages on screen, and the alerts read every low-stock page from the server.
        const keep = shownFor.current.query === listUrl ? shownFor.current.count : 0;
        const [page, categoryData, low] = await Promise.all([
          refetchPages<Product>(`${base}${listUrl}`, "products", keep),
          api<{ categories: Category[] }>(`${base}/categories`),
          mode === "inventory"
            ? fetchAllPages<Product>(`${base}/products?limit=100&lowStock=true`, "products")
            : null,
        ]);
        shownFor.current = { query: listUrl, count: page.rows.length };
        setProducts(page.rows);
        setCursor(page.nextCursor);
        if (low) setLowStockRows(low);
        setCategories(categoryData.categories);
        setMessage(null);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "تعذر تحميل بيانات المنتج.");
      } finally {
        setLoading(false);
        setSearching(false);
      }
    },
    [base, listUrl, mode]
  );

  // PG-6: a query-driven reload is QUIET. The loading branch below replaces the
  // whole workspace, which would unmount the search box and steal the caret on
  // every debounce tick; only a first load or a store switch earns it.
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    const quiet = loadedFor.current === base;
    loadedFor.current = base;
    void refresh(quiet);
  }, [refresh, base]);

  // PG-6: the palette's debounce, to the millisecond. Below the floor the
  // applied query is EMPTY — the unfiltered list is what sits behind the short
  // -query notice, so clearing the box restores it without a second round trip.
  useEffect(() => {
    const trimmed = listFilter.trim();
    const next = trimmed.length >= MIN_SEARCH_LENGTH ? trimmed : "";
    if (next === appliedQuery) {
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(() => setAppliedQuery(next), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [listFilter, appliedQuery]);

  // Phase 20A: a product is low-stock when ANY of its variants is low-stock
  // (matching the server-side merchant filter); legacy payloads without
  // variants fall back to the product flag.
  const lowStock = useMemo(
    () =>
      lowStockRows.filter((product) =>
        product.variants?.length
          ? product.variants.some((variant) => variant.isLowStock)
          : product.isLowStock
      ),
    [lowStockRows]
  );
  const trimmedFilter = listFilter.trim();
  const tooShort = trimmedFilter.length > 0 && trimmedFilter.length < MIN_SEARCH_LENGTH;

  async function loadMore(after: string) {
    if (!base) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage<Product>(`${base}${listUrl}`, "products", after);
      setProducts((current) => [...current, ...page.rows]);
      shownFor.current = { query: listUrl, count: products.length + page.rows.length };
      setCursor(page.nextCursor);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تحميل بيانات المنتج.");
    } finally {
      setLoadingMore(false);
    }
  }

  /** Null once saved; otherwise the reason, which the open form shows beside what was typed. */
  async function saveProduct(product: Product, values: Record<string, unknown>) {
    if (!base) return null;
    setBusy(true);
    // ق-243: stock leaves the PATCH. The editor used to resend the quantity it
    // had LOADED on every save, and the server wrote it over the live stock —
    // a till sale that landed since the page opened was silently undone by a
    // typo fix in the description. Stock now travels ONLY when the merchant
    // changed the field, and only through the inventory door, carrying the
    // number he saw (`expectedStockQuantity`) so a stale tab is refused with
    // 409 instead of overwriting a sale.
    const { stockQuantity, ...catalogValues } = values;
    try {
      await api(`${base}/products/${product.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(catalogValues),
      });
      if (typeof stockQuantity === "number" && stockQuantity !== product.stockQuantity) {
        await api(`${base}/products/${product.id}/inventory`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            stockQuantity,
            expectedStockQuantity: product.stockQuantity,
            reason: "تعديل من شاشة المنتج",
          }),
        });
      }
      setEditing(null);
      await refresh();
      setMessage(t("productForm.updated"));
      return null;
    } catch (error) {
      // The refresh on failure is not cosmetic: a 409 STOCK_CHANGED means the
      // number on screen is wrong, and the merchant must see the live one before
      // he decides again. Quiet, so the open form keeps what he typed.
      const reason = failureText(error, t("productForm.updateFailed"));
      await refresh(true);
      setMessage(reason);
      return reason;
    } finally {
      setBusy(false);
    }
  }

  function askRemoveProduct(product: Product) {
    setMessage(null);
    deletion.ask({
      entityType: "product",
      id: product.id,
      label: product.name,
      secondary: product.sku,
    });
  }

  // MD-1 «نسخ منتج بنقرة»: the server copies the product, its category and ALL
  // variants with fresh `-COPY…` SKUs. The copy starts at ZERO stock and WITHOUT
  // images — both stated up-front so the merchant is never surprised.
  async function duplicate(product: Product) {
    const question = `سيتم إنشاء نسخة من «${product.name}» بكل متغيراتها.`;
    if (!base || !(await askConfirm(question, { detail: COPY_DETAIL, confirmLabel: "نسخ" })))
      return;
    setBusy(true);
    try {
      const created = await api<{ product: Product }>(`${base}/products/${product.id}/duplicate`, {
        method: "POST",
      });
      await refresh();
      setMessage(
        `تم إنشاء نسخة «${created.product.name}» بـ SKU ${created.product.sku} — مسودّة غير منشورة، المخزون صفر والصور غير منسوخة.`
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر نسخ المنتج.");
    } finally {
      setBusy(false);
    }
  }

  if (mode.startsWith("categories")) return <CategoryManager storeSlug={storeSlug} />;
  if (mode === "import-export") return <CsvTransferPanel storeSlug={storeSlug} />;
  if (!storeSlug)
    return (
      <div className="rounded-[24px] border border-codiq-danger-border bg-codiq-danger-soft p-6 text-sm leading-7 text-codiq-danger-hover">
        <ShieldAlert className="mb-3 h-6 w-6" />
        اختر متجرًا من «متاجري» قبل إدارة المنتجات. لا تُحمّل واجهة المنتجات بيانات من دون سياق متجر
        صريح.
      </div>
    );
  if (loading) return <LoadingSkeleton label="جارٍ تحميل كتالوج المتجر…" boxed />;

  return (
    <div className="space-y-5">
      {sharing ? (
        <ProductShareCard
          storeSlug={storeSlug}
          product={{
            id: sharing.id,
            name: sharing.name,
            priceIqd: sharing.priceIqd, // ق-238: بطاقة المشاركة تُرسَم على canvas بحجمٍ اجتماعيّ — تأخذ «full».
            imageUrl: sharing.images[0]
              ? `${base}/products/${sharing.id}/images/${sharing.images[0].id}?v=full`
              : null,
          }}
          onClose={() => setSharing(null)}
        />
      ) : null}
      <SaidLine>{message}</SaidLine>
      <DeletionFlow
        storeSlug={storeSlug}
        deletion={deletion}
        reload={refresh}
        say={setMessage}
        restored="أُعيد العنصر إلى متجرك."
        deactivated="أُخفي المنتج عن الزبائن وبقي في لوحتك."
      />
      {mode === "add" && base ? (
        <AddProductForm base={base} categories={categories} onSaved={() => void refresh(true)} />
      ) : null}
      {mode === "inventory" && base ? (
        <div className="space-y-3">
          {/* RI-1: the returns-inspection queue lives on the INVENTORY screen — the goods decision
        is inventory authority; staff gating rides the screen's own inventory.update. */}
          <ReturnInspectionCard storeSlug={storeSlug} />
          <ReturnInspectionHistory storeSlug={storeSlug} />
          {lowStock.map((product) => (
            <VariantInventoryPanel
              key={product.id}
              base={base}
              product={{ id: product.id, name: product.name, variants: product.variants ?? [] }}
              onChanged={() => void refresh(true)}
            />
          ))}
          {!lowStock.length ? (
            <div className="rounded-[24px] bg-codiq-success-soft p-6 text-sm text-codiq-success">
              لا توجد تنبيهات نفاد أو انخفاض مخزون حاليًا.
            </div>
          ) : null}
          <InventoryMovementsPanel
            storeSlug={storeSlug}
            products={products.map((product) => ({ id: product.id, name: product.name }))}
          />
        </div>
      ) : null}
      {mode === "list" ? (
        <ProductListSection
          products={products}
          categories={categories}
          activeQuery={activeQuery}
          searching={searching}
          tooShort={tooShort}
          listFilter={listFilter}
          setListFilter={setListFilter}
          filters={filters}
          setFilters={setFilters}
          prefs={prefs}
          onRefresh={() => void refresh()}
          cursor={cursor}
          loadingMore={loadingMore}
          onLoadMore={(after) => void loadMore(after)}
          renderCard={(product) => (
            <CatalogProductCard
              key={product.id}
              shows={prefs.shows}
              product={product}
              base={base}
              categories={categories}
              busy={busy}
              editing={editing === product.id}
              variantsOpen={variantsOpen === product.id}
              actions={{
                onEdit: () => setEditing(product.id),
                onShare: () => setSharing(product),
                onDuplicate: () => void duplicate(product),
                onRemove: () => askRemoveProduct(product),
                onToggleVariants: () =>
                  setVariantsOpen(variantsOpen === product.id ? null : product.id),
              }}
              onSave={(values) => saveProduct(product, values)}
              onCancel={() => setEditing(null)}
              onVariantsChanged={() => void refresh(true)}
            />
          )}
        />
      ) : null}
    </div>
  );
}
