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
import { ProductPicturesPanel } from "./pictures-panel";
import { ProductSalePanel } from "./sale-panel";
import { ProductEditor } from "./editor";
import { PreviewLink } from "./preview-link";
import type { ProductField } from "./list-filters";
import { type Category, type Product } from "./shared";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { iqd, num } from "@/lib/locale";
import { useMay } from "@/lib/may";

/** ق-280: a draft or a hidden product says so — never a silent absence from the shop. */
function PublicationChip({ product }: { product: Product }) {
  if (product.isActive) return null;
  return (
    <Badge data-testid={`product-status-${product.sku}`} tone="warning">
      {product.isDraft ? "مسودّة — لا يراها الزبائن" : "مخفيّ عن الزبائن"}
    </Badge>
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
          {product.requiresPrescription ? <Badge tone="accent">بوصفة طبية</Badge> : null}
          <PublicationChip product={product} />
          {shows("stock") ? <StockChip product={product} /> : null}
        </div>
        {shows("pricing") ? (
          <p
            className="mt-1 text-xs text-codiq-text-muted"
            data-testid={`product-pricing-${product.sku}`}
          >
            الرمز: {product.sku} · {iqd(product.priceIqd)} · الكمية: {num(product.stockQuantity)}
          </p>
        ) : null}
        {shows("shelf") ? (
          <p className="mt-1 text-xs text-codiq-text-muted">
            {product.category?.name ?? "بلا تصنيف"} · {num(product.images.length)} صورة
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
    <Badge tone={product.isLowStock ? "danger" : "success"}>
      {product.isLowStock ? "مخزون منخفض" : "المخزون متاح"}
    </Badge>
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
  const may = useMay();
  const mayChange = may("catalog.products.update");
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
      {product.isActive || !mayChange ? null : (
        <Button
          {...action(`product-publish-${product.sku}`, actions.onPublish, busy)}
          variant="default"
        >
          <Send className="ml-1 h-3.5 w-3.5" />
          {product.isDraft ? "نشر" : "إظهار في المتجر"}
        </Button>
      )}
      {mayChange ? (
        <Button {...action(`product-edit-${product.sku}`, actions.onEdit)}>
          <Pencil className="ml-1 h-3.5 w-3.5" />
          تعديل
        </Button>
      ) : null}
      <Button {...action(`product-share-${product.sku}`, actions.onShare)}>
        <Share2 className="ml-1 h-3.5 w-3.5" />
        مشاركة
      </Button>
      {may("catalog.products.create") ? (
        <Button {...action(`product-duplicate-${product.sku}`, actions.onDuplicate, busy)}>
          <CopyPlus className="ml-1 h-3.5 w-3.5" />
          نسخ
        </Button>
      ) : null}
      {may("catalog.products.delete") ? (
        <Button
          {...action(`product-delete-${product.sku}`, actions.onRemove)}
          className="border-codiq-danger-border text-codiq-danger-hover hover:bg-codiq-danger-soft"
        >
          <Trash2 className="ml-1 h-3.5 w-3.5" />
          إزالة
        </Button>
      ) : null}
      <Button
        {...action(`product-variants-toggle-${product.sku}`, actions.onToggleVariants)}
        aria-expanded={variantsOpen}
      >
        <Boxes className="ml-1 h-3.5 w-3.5" />
        الخيارات ({num(product.variants?.length ?? 1)})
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
  onSave: (values: Record<string, unknown>) => Promise<string | null>;
  onCancel: () => void;
  onVariantsChanged: () => void;
}) {
  const { product, base } = props;
  const mayChange = useMay()("catalog.products.update");
  return (
    <Card as="article" look="sm">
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
          {base ? (
            <ProductPicturesPanel
              base={base}
              product={product}
              onChanged={props.onVariantsChanged}
            />
          ) : null}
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
            actions={{ ...props.actions, onPublish: () => void props.onSave({ isActive: true }) }}
          />
          {product.isActive || !base || !mayChange ? null : (
            <PreviewLink base={base} product={product} />
          )}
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
    </Card>
  );
}
