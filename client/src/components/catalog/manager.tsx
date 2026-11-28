/**
 * The merchant's catalog — manager. Split verbatim from ProductCatalogManager.tsx (review batch
 * 7, ت-٥);
 * ProductCatalogManager.tsx re-exports what it always exported.
 */
import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import {
  type AttributeGroup,
  cleanAttributes,
  AttributesEditor,
} from "@/components/AttributesEditor";
// PG-2: `window.confirm` could not state a single consequence, could not carry
// a «تراجع», and could not answer a 409 without throwing the merchant back to
// square one. The shared sheet does all three (plan §4).
import {
  type DeleteTarget,
  type SoftDeleteResponse,
  UndoBar,
  DeleteConfirmSheet,
} from "@/components/DeleteConfirmSheet";
import {
  ShieldAlert,
  LoaderCircle,
  ImagePlus,
  Pencil,
  Share2,
  CopyPlus,
  Trash2,
  Boxes,
  PackagePlus,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { VariantManager, VariantInventoryPanel } from "@/components/VariantManager";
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
  allowedImageTypes,
  money,
  Input,
  SHORT_QUERY_MESSAGE,
} from "./shared";
import { CategoryManager } from "./categories";
import { CsvTransferPanel } from "./csv";
import { ProductEditor } from "./editor";

export function ProductCatalogManager({ storeSlug, mode }: { storeSlug?: string; mode: Mode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // MD-4: the product being turned into a share image, or null.
  const [sharing, setSharing] = useState<Product | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [variantsOpen, setVariantsOpen] = useState<string | null>(null);
  // PG-2 cleanup: `mode.startsWith("categories")` returns <CategoryManager/> a
  // few lines below, so this component's OWN category form and list were
  // unreachable long before this branch. They are gone rather than converted —
  // porting the delete sheet into code that cannot render would have been
  // adding new dead code to old.
  const [newProduct, setNewProduct] = useState({
    sku: "",
    name: "",
    description: "",
    priceIqd: "",
    stockQuantity: "0",
    lowStockThreshold: "0",
    categoryId: "",
    requiresPrescription: false,
    attributes: [] as AttributeGroup[],
  });
  const [files, setFiles] = useState<File[]>([]);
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
  // PG-2: the sheet is opened by setting a target; the undo bar survives until
  // the merchant dismisses it or acts again.
  const [deleteTarget, setDeleteTarget] = useState<(DeleteTarget & { label: string }) | null>(null);
  const [undo, setUndo] = useState<{ result: SoftDeleteResponse; label: string } | null>(null);

  const base = storeSlug ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/catalog` : null;
  // PG-6: the search box belongs to the LIST screen. «الجرد» and the returns
  // queue read the same `products` array and have no search box of their own,
  // so a `?q=` left in the address bar must not narrow their haystack.
  const activeQuery = mode === "list" ? appliedQuery : "";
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
        const query = activeQuery ? `&q=${encodeURIComponent(activeQuery)}` : "";
        const [productData, categoryData] = await Promise.all([
          api<{ products: Product[] }>(`${base}/products?limit=100${query}`),
          api<{ categories: Category[] }>(`${base}/categories`),
        ]);
        setProducts(productData.products);
        setCategories(categoryData.categories);
        setMessage(null);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "تعذر تحميل بيانات المنتج.");
      } finally {
        setLoading(false);
        setSearching(false);
      }
    },
    [base, activeQuery]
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
      products.filter((product) =>
        product.variants?.length
          ? product.variants.some((variant) => variant.isLowStock)
          : product.isLowStock
      ),
    [products]
  );
  const trimmedFilter = listFilter.trim();
  const tooShort = trimmedFilter.length > 0 && trimmedFilter.length < MIN_SEARCH_LENGTH;

  function validateFiles(selected: File[]) {
    if (selected.length > 8) throw new Error("يمكن رفع 8 صور كحد أقصى لكل منتج.");
    // ق-238: خمسةَ عشر لا خمسة. الخمسة كانت سقفَ تخزينٍ يرتدي ثوبَ قاعدة رفع،
    // وهاتفٌ بـ48 ميغابكسل يتجاوزها روتينياً — فيُرفَض التاجر ويستنتج أنّ
    // المنصّة معطوبة. الخادم يُعيد ترميز ما يصله، فما يُخزَّن ~٥٦٠ كيلو مهما رفع.
    if (selected.some((file) => !allowedImageTypes.has(file.type) || file.size > 15 * 1024 * 1024))
      throw new Error("الصور المسموحة هي JPEG أو PNG أو WebP وبحجم لا يتجاوز 15 MB.");
  }

  async function createProduct(event: React.FormEvent) {
    event.preventDefault();
    if (!base) return;
    try {
      validateFiles(files);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "صور المنتج غير صالحة.");
      return;
    }
    setBusy(true);
    try {
      const created = await api<{ product: Product }>(`${base}/products`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...newProduct,
          priceIqd: Number(newProduct.priceIqd),
          stockQuantity: Number(newProduct.stockQuantity),
          lowStockThreshold: Number(newProduct.lowStockThreshold),
          categoryId: newProduct.categoryId || null,
          attributes: cleanAttributes(newProduct.attributes),
        }),
      });
      if (files.length) {
        const form = new FormData();
        files.forEach((file) => form.append("images", file));
        await api(`${base}/products/${created.product.id}/images`, { method: "POST", body: form });
      }
      setNewProduct({
        sku: "",
        name: "",
        description: "",
        priceIqd: "",
        stockQuantity: "0",
        lowStockThreshold: "0",
        categoryId: "",
        requiresPrescription: false,
        attributes: [] as AttributeGroup[],
      });
      setFiles([]);
      await refresh();
      setMessage("تم إنشاء المنتج وصوره داخل المتجر الحالي.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر إنشاء المنتج.");
    } finally {
      setBusy(false);
    }
  }

  async function saveProduct(product: Product, values: Record<string, unknown>) {
    if (!base) return;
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
      setMessage("تم تحديث المنتج.");
    } catch (error) {
      // The refresh on failure is not cosmetic: a 409 STOCK_CHANGED means the
      // number on screen is wrong, and the merchant must see the live one before
      // he decides again.
      setMessage(error instanceof Error ? error.message : "تعذر تحديث المنتج.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function askRemoveProduct(product: Product) {
    setUndo(null);
    setMessage(null);
    setDeleteTarget({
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
    if (
      !base ||
      !window.confirm(
        `سيتم إنشاء نسخة من «${product.name}» بكل متغيراتها.\nالنسخة تُحفظ كمسودّة غير منشورة، ومخزونها يبدأ من صفر، والصور لا تُنسخ في هذه النسخة الأولى.\nانشريها بنفسك بعد ضبط المخزون والسعر.`
      )
    )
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
      <div className="rounded-[24px] border border-[#F3CBCA] bg-[#FFF7F7] p-6 text-sm leading-7 text-[#9B3733]">
        <ShieldAlert className="mb-3 h-6 w-6" />
        اختر متجرًا عبر مسار لوحة التاجر المقيد بـ`store-slug` قبل إدارة المنتجات. لا تُحمّل واجهة
        المنتجات بيانات من دون سياق متجر صريح.
      </div>
    );
  if (loading)
    return (
      <div className="flex items-center gap-3 rounded-[24px] bg-[var(--codiq-surface)] p-7 text-sm text-[#61708A]">
        <LoaderCircle className="h-5 w-5 animate-spin text-[var(--codiq-accent)]" />
        جارٍ تحميل كتالوج المتجر…
      </div>
    );

  const ProductCard = ({ product }: { product: Product }) => (
    <article className="rounded-2xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] p-4 shadow-sm">
      <div className="flex items-start gap-4">
        <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-[var(--codiq-accent-soft)] text-xs text-[#416B9E]">
          {product.images[0] ? (
            <img
              src={`${base}/products/${product.id}/images/${product.images[0].id}?v=thumb`}
              alt={product.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <ImagePlus className="h-5 w-5" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-[#273753]">{product.name}</h3>
            {product.requiresPrescription ? (
              <span className="rounded-full bg-[#F2EEFF] px-2.5 py-1 text-[11px] font-bold text-[#6955B7]">
                بوصفة طبية
              </span>
            ) : null}
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${product.isLowStock ? "bg-[var(--codiq-danger-soft)] text-[#B44B40]" : "bg-[var(--codiq-success-soft)] text-[var(--codiq-success)]"}`}
            >
              {product.isLowStock ? "مخزون منخفض" : "المخزون متاح"}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--codiq-text-muted)]">
            SKU: {product.sku} · {money.format(product.priceIqd)} د.ع · الكمية:{" "}
            {product.stockQuantity}
          </p>
          <p className="mt-1 text-xs text-[var(--codiq-text-muted)]">
            {product.category?.name ?? "بلا تصنيف"} · {product.images.length} صورة
          </p>
        </div>
      </div>
      {editing === product.id ? (
        <ProductEditor
          product={product}
          categories={categories}
          busy={busy}
          onSave={(values) => void saveProduct(product, values)}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(product.id)}>
            <Pencil className="ml-1 h-3.5 w-3.5" />
            تعديل
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid={`product-share-${product.sku}`}
            onClick={() => setSharing(product)}
          >
            <Share2 className="ml-1 h-3.5 w-3.5" />
            مشاركة
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            data-testid={`product-duplicate-${product.sku}`}
            onClick={() => void duplicate(product)}
          >
            <CopyPlus className="ml-1 h-3.5 w-3.5" />
            نسخ
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid={`product-delete-${product.sku}`}
            className="border-[#F0C7C4] text-[#B34B43] hover:bg-[#FFF7F7]"
            onClick={() => askRemoveProduct(product)}
          >
            <Trash2 className="ml-1 h-3.5 w-3.5" />
            إزالة
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid={`product-variants-toggle-${product.sku}`}
            aria-expanded={variantsOpen === product.id}
            onClick={() => setVariantsOpen(variantsOpen === product.id ? null : product.id)}
          >
            <Boxes className="ml-1 h-3.5 w-3.5" />
            المتغيرات ({product.variants?.length ?? 1})
          </Button>
        </div>
      )}
      {variantsOpen === product.id && base ? (
        <VariantManager
          base={base}
          productId={product.id}
          initial={product.variants}
          onChanged={() => void refresh(true)}
        />
      ) : null}
    </article>
  );

  return (
    <div className="space-y-5" dir="rtl">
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
      {message ? (
        <div className="rounded-2xl border border-[#D8E6F8] bg-[var(--codiq-canvas)] px-4 py-3 text-sm text-[#35577F]">
          {message}
        </div>
      ) : null}
      {undo ? (
        <UndoBar
          result={undo.result}
          label={undo.label}
          storeSlug={storeSlug}
          onUndone={() => {
            setUndo(null);
            void refresh();
            setMessage("أُعيد العنصر إلى متجرك.");
          }}
          onDismiss={() => setUndo(null)}
        />
      ) : null}
      {deleteTarget ? (
        <DeleteConfirmSheet
          storeSlug={storeSlug}
          target={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={(result) => {
            setUndo({ result, label: deleteTarget.label });
            void refresh();
          }}
          onDeactivated={() => {
            void refresh();
            setMessage("أُخفي المنتج عن الزبائن وبقي في لوحتك.");
          }}
        />
      ) : null}
      {mode === "add" ? (
        <form
          onSubmit={createProduct}
          className="space-y-5 rounded-[26px] border border-[var(--codiq-surface)] bg-[var(--codiq-surface)] p-6 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-8"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--codiq-accent-soft)] text-[var(--codiq-accent)]">
              <PackagePlus className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-bold text-[#273753]">إضافة منتج فعلي</h2>
              <p className="text-xs text-[var(--codiq-text-muted)]">
                سيُربط المنتج والتصنيف والصور والمخزون بالمتجر الحالي فقط.
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              required
              label="اسم المنتج"
              value={newProduct.name}
              onChange={(event) => setNewProduct({ ...newProduct, name: event.target.value })}
            />
            <Input
              required
              label="SKU"
              value={newProduct.sku}
              onChange={(event) => setNewProduct({ ...newProduct, sku: event.target.value })}
            />
            <Input
              required
              type="number"
              min="0"
              label="السعر بالدينار العراقي"
              value={newProduct.priceIqd}
              onChange={(event) => setNewProduct({ ...newProduct, priceIqd: event.target.value })}
            />
            <Input
              type="number"
              min="0"
              label="كمية المخزون"
              value={newProduct.stockQuantity}
              onChange={(event) =>
                setNewProduct({ ...newProduct, stockQuantity: event.target.value })
              }
            />
            <Input
              type="number"
              min="0"
              label="حد تنبيه المخزون"
              value={newProduct.lowStockThreshold}
              onChange={(event) =>
                setNewProduct({ ...newProduct, lowStockThreshold: event.target.value })
              }
            />
            <label className="block text-right">
              <span className="mb-1.5 block text-xs font-bold text-[var(--codiq-text-secondary)]">
                التصنيف
              </span>
              <select
                value={newProduct.categoryId}
                onChange={(event) =>
                  setNewProduct({ ...newProduct, categoryId: event.target.value })
                }
                className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3.5 py-2.5 text-sm text-[var(--codiq-text)]"
              >
                <option value="">بلا تصنيف</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-right">
            <span className="mb-1.5 block text-xs font-bold text-[var(--codiq-text-secondary)]">
              الوصف
            </span>
            <textarea
              value={newProduct.description}
              onChange={(event) =>
                setNewProduct({ ...newProduct, description: event.target.value })
              }
              rows={4}
              className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3.5 py-2.5 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
            />
          </label>
          <AttributesEditor
            value={newProduct.attributes}
            onChange={(attributes) => setNewProduct({ ...newProduct, attributes })}
          />
          <label className="flex items-start gap-3 rounded-2xl border border-[#E4D9F3] bg-[#FBF9FF] p-4 text-right">
            <input
              type="checkbox"
              data-testid="product-requires-prescription"
              checked={newProduct.requiresPrescription}
              onChange={(event) =>
                setNewProduct({ ...newProduct, requiresPrescription: event.target.checked })
              }
              className="mt-1 h-4 w-4 accent-[#6955B7]"
            />
            <span>
              <span className="block text-sm font-bold text-[#4B3E7E]">منتج بوصفة طبية</span>
              <span className="mt-1 block text-xs leading-6 text-[var(--codiq-text-muted)]">
                يطلب المتجر من الزبون رفع صورة الوصفة بعد إنشاء الطلب، ولا يمكن نقل الطلب إلى «قيد
                المعالجة» قبل اعتمادها.
              </span>
            </span>
          </label>
          <label className="block rounded-2xl border border-dashed border-[#B8CBE8] bg-[var(--codiq-surface-sunken)] p-4 text-right">
            <span className="mb-2 flex items-center gap-2 text-sm font-bold text-[#38557C]">
              <ImagePlus className="h-4 w-4" />
              صور المنتج
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
              className="block w-full text-xs text-[#60728D]"
            />
            <span className="mt-2 block text-[11px] text-[#7B8BA1]">
              JPEG / PNG / WebP، 5 MB لكل صورة، و8 صور كحد أقصى.{" "}
              {files.length ? `تم اختيار ${files.length} صورة.` : ""}
            </span>
          </label>
          <Button
            disabled={busy}
            type="submit"
            className="rounded-xl bg-[var(--codiq-accent)] px-5"
          >
            {busy ? (
              <LoaderCircle className="ml-2 h-4 w-4 animate-spin" />
            ) : (
              <PackagePlus className="ml-2 h-4 w-4" />
            )}
            إنشاء المنتج
          </Button>
        </form>
      ) : null}
      {mode === "inventory" && base ? (
        <div className="space-y-3">
          {/* RI-1: the returns-inspection queue lives on the INVENTORY screen — the
        goods decision is inventory authority, and staff gating rides the same
        inventory.update the screen itself already requires. */}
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
            <div className="rounded-[24px] bg-[var(--codiq-success-soft)] p-6 text-sm text-[var(--codiq-success)]">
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
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-[#435672]" data-testid="product-list-count">
              {activeQuery
                ? `${products.length} منتج يطابق «${activeQuery}» في كامل المتجر`
                : `${products.length} منتج في المتجر الحالي`}
              {searching ? (
                <span className="ms-2 text-xs font-semibold text-[var(--codiq-text-muted)]">
                  جارٍ البحث…
                </span>
              ) : null}
            </p>
            <div className="flex items-center gap-2">
              <input
                aria-label="البحث في منتجات المتجر"
                data-testid="product-list-filter"
                value={listFilter}
                onChange={(event) => setListFilter(event.target.value)}
                placeholder="ابحث بالاسم أو SKU…"
                className="w-52 rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2 text-xs text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
              />
              {listFilter ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => setListFilter("")}>
                  مسح
                </Button>
              ) : null}
              <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}>
                <RefreshCw className="ml-1 h-3.5 w-3.5" />
                تحديث
              </Button>
            </div>
          </div>
          {/* PG-6: the floor the server's schema enforces, said on the client so a
          single character never becomes a 400 the merchant has to read. */}
          {tooShort ? (
            <div
              data-testid="product-search-min-length"
              className="rounded-[24px] bg-[var(--codiq-surface)] p-7 text-sm text-[var(--codiq-text-muted)]"
            >
              {SHORT_QUERY_MESSAGE}
            </div>
          ) : (
            <>
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
              {!products.length ? (
                <div className="rounded-[24px] bg-[var(--codiq-surface)] p-7 text-sm text-[var(--codiq-text-muted)]">
                  {activeQuery
                    ? "لا يطابق أي منتج هذه التصفية."
                    : "لا توجد منتجات بعد. استخدم «إضافة منتج» لإنشاء أول منتج فعلي."}
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
