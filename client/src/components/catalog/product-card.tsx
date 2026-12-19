/**
 * One product in the merchant's catalog list — review batch 7, ت-٦.
 *
 * It was a component DEFINED INSIDE ProductCatalogManager's render (`const ProductCard = …`), so
 * every re-render of the catalog made a new component type: React unmounted and re-mounted the
 * card, and the edit form and the variants manager inside it lost what the merchant had typed
 * whenever anything else on the page changed (the share sheet, a notice, a quiet refresh).
 * Here, at module level, it keeps its state across the parent's renders.
 */
import { Boxes, CopyPlus, ImagePlus, Pencil, Send, Share2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VariantManager } from "@/components/VariantManager";
import { ProductBrandField } from "./brand-field";
import { ProductCostPanel } from "./cost-panel";
import { ProductInsightsPanel } from "./insights-panel";
import { ProductDigitalPanel } from "./digital-panel";
import { ProductSalePanel } from "./sale-panel";
import { ProductEditor } from "./editor";
import { PreviewLink } from "./preview-link";
import type { ProductField } from "./list-filters";
import { type Category, type Product, money } from "./shared";

/** ق-280: a draft or a hidden product says so — never a silent absence from the shop. */
function PublicationChip({ product }: { product: Product }) {
  if (product.isActive) return null;
  return (
    <span
      data-testid={`product-status-${product.sku}`}
      className="rounded-full bg-codiq-warning-soft px-2.5 py-1 text-[11px] font-bold text-codiq-warning"
    >
      {product.isDraft ? "مسودّة — لا يراها الزبائن" : "مخفيّ عن الزبائن"}
    </span>
  );
}

/** ل-10: every field shows unless the merchant hid it in «العرض». */
type Shows = (field: ProductField) => boolean;
const showsAll: Shows = () => true;

function ProductSummary(props: { product: Product; base: string | null; shows: Shows }) {
  const { product, base, shows } = props;
  return (
    <div className="flex items-start gap-4">
      {shows("photo") ? <ProductThumb product={product} base={base} /> : null}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-codiq-text">{product.name}</h3>
          {product.requiresPrescription ? (
            <span className="rounded-full bg-codiq-accent-soft px-2.5 py-1 text-[11px] font-bold text-codiq-highlight">
              بوصفة طبية
            </span>
          ) : null}
          <PublicationChip product={product} />
          {shows("stock") ? <StockChip product={product} /> : null}
        </div>
        {shows("pricing") ? (
          <p
            className="mt-1 text-xs text-codiq-text-muted"
            data-testid={`product-pricing-${product.sku}`}
          >
            SKU: {product.sku} · {money.format(product.priceIqd)} د.ع · الكمية:{" "}
            {product.stockQuantity}
          </p>
        ) : null}
        {shows("shelf") ? (
          <p className="mt-1 text-xs text-codiq-text-muted">
            {product.category?.name ?? "بلا تصنيف"} · {product.images.length} صورة
          </p>
        ) : null}
      </div>
    </div>
  );
}

function ProductThumb({ product, base }: { product: Product; base: string | null }) {
  return (
    <div
      data-testid={`product-photo-${product.sku}`}
      className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-codiq-accent-soft text-xs text-codiq-accent-hover"
    >
      {product.images[0] ? (
        <img
          loading="lazy"
          src={`${base}/products/${product.id}/images/${product.images[0].id}?v=thumb`}
          alt={product.name}
          className="h-full w-full object-cover"
        />
      ) : (
        <ImagePlus className="h-5 w-5" />
      )}
    </div>
  );
}

function StockChip({ product }: { product: Product }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${product.isLowStock ? "bg-codiq-danger-soft text-codiq-danger-on-soft" : "bg-codiq-success-soft text-codiq-success"}`}
    >
      {product.isLowStock ? "مخزون منخفض" : "المخزون متاح"}
    </span>
  );
}

type ProductCardActions = {
  onEdit: () => void;
  onPublish: () => void;
  onShare: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onToggleVariants: () => void;
};

function ProductActions({
  product,
  busy,
  variantsOpen,
  actions,
}: {
  product: Product;
  busy: boolean;
  variantsOpen: boolean;
  actions: ProductCardActions;
}) {
  const action = (testId: string | undefined, onClick: () => void, disabled = false) => ({
    type: "button" as const,
    variant: "outline" as const,
    size: "sm" as const,
    "data-testid": testId,
    disabled,
    onClick,
  });
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {product.isActive ? null : (
        <Button
          {...action(`product-publish-${product.sku}`, actions.onPublish, busy)}
          variant="default"
        >
          <Send className="ml-1 h-3.5 w-3.5" />
          {product.isDraft ? "نشر" : "إظهار في المتجر"}
        </Button>
      )}
      <Button {...action(`product-edit-${product.sku}`, actions.onEdit)}>
        <Pencil className="ml-1 h-3.5 w-3.5" />
        تعديل
      </Button>
      <Button {...action(`product-share-${product.sku}`, actions.onShare)}>
        <Share2 className="ml-1 h-3.5 w-3.5" />
        مشاركة
      </Button>
      <Button {...action(`product-duplicate-${product.sku}`, actions.onDuplicate, busy)}>
        <CopyPlus className="ml-1 h-3.5 w-3.5" />
        نسخ
      </Button>
      <Button
        {...action(`product-delete-${product.sku}`, actions.onRemove)}
        className="border-codiq-danger-border text-codiq-danger-hover hover:bg-codiq-danger-soft"
      >
        <Trash2 className="ml-1 h-3.5 w-3.5" />
        إزالة
      </Button>
      <Button
        {...action(`product-variants-toggle-${product.sku}`, actions.onToggleVariants)}
        aria-expanded={variantsOpen}
      >
        <Boxes className="ml-1 h-3.5 w-3.5" />
        المتغيرات ({product.variants?.length ?? 1})
      </Button>
    </div>
  );
}

export function CatalogProductCard(props: {
  product: Product;
  shows?: Shows;
  base: string | null;
  categories: Category[];
  busy: boolean;
  editing: boolean;
  variantsOpen: boolean;
  actions: Omit<ProductCardActions, "onPublish">;
  onSave: (values: Record<string, unknown>) => void;
  onCancel: () => void;
  onVariantsChanged: () => void;
}) {
  const { product, base } = props;
  return (
    <article className="rounded-2xl border border-codiq-border bg-codiq-surface p-4 shadow-sm">
      <ProductSummary product={product} base={base} shows={props.shows ?? showsAll} />
      {props.editing ? (
        <>
          <ProductEditor
            product={product}
            categories={props.categories}
            busy={props.busy}
            onSave={props.onSave}
            onCancel={props.onCancel}
          />
          {base ? <ProductBrandField base={base} product={product} /> : null}
          {base ? <ProductSalePanel base={base} product={product} /> : null}
          {base ? <ProductCostPanel base={base} productId={product.id} /> : null}
          {base ? <ProductDigitalPanel base={base} productId={product.id} /> : null}
          {base ? <ProductInsightsPanel base={base} productId={product.id} /> : null}
        </>
      ) : (
        <>
          <ProductActions
            product={product}
            busy={props.busy}
            variantsOpen={props.variantsOpen}
            actions={{ ...props.actions, onPublish: () => props.onSave({ isActive: true }) }}
          />
          {product.isActive || !base ? null : <PreviewLink base={base} product={product} />}
        </>
      )}
      {props.variantsOpen && base ? (
        <VariantManager
          base={base}
          productId={product.id}
          initial={product.variants}
          onChanged={props.onVariantsChanged}
        />
      ) : null}
    </article>
  );
}
