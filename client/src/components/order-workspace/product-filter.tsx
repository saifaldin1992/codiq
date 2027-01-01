/**
 * Ideas study ع-2 — «orders containing this product (and this variant)». The merchant types two
 * letters of a name or SKU, picks the product from the catalog's own search, then optionally one
 * of its variants. A staff member who cannot view the catalog does not get the picker: the search
 * answers 403 and the field hides itself rather than showing an error on the orders page.
 */
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import type { PriceCut } from "@shared/merchant/live-price";
import { optionName } from "@shared/orders/option-name";
import { SelectField, TextField } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";

export type Variant = {
  id: string;
  name: string;
  sku: string;
  isDefault: boolean;
  /** Read by the manual order's picker (ج-1); the board filter needs only the names. */
  priceIqd?: number;
  stockQuantity?: number;
  isActive?: boolean;
};
export type Product = {
  id: string;
  name: string;
  sku: string;
  cuts?: PriceCut[];
  variants: Variant[];
};

export function useProductSearch(storeSlug: string, needle: string) {
  const [found, setFound] = useState<Product[]>([]);
  const [forbidden, setForbidden] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  useEffect(() => {
    const q = needle.trim();
    if (q.length < 2) {
      setFound([]);
      return;
    }
    let live = true;
    const timer = window.setTimeout(() => {
      const store = encodeURIComponent(storeSlug);
      const query = new URLSearchParams({ q, limit: "8" }).toString();
      dashboardApi<{ products: Product[] }>(
        `/api/merchant/stores/${store}/catalog/products?${query}`
      )
        .then((answer) => live && (setFound(answer.products), setWhy(null)))
        .catch((error: { status?: number }) => {
          if (!live) return;
          setFound([]);
          if (error?.status === 403) setForbidden(true);
          else setWhy(failureText(error));
        });
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [storeSlug, needle]);
  return { found, forbidden, why };
}

function PickedProduct({
  product,
  variantId,
  onVariant,
  onClear,
}: {
  product: Product;
  variantId: string;
  onVariant: (variantId: string) => void;
  onClear: () => void;
}) {
  const variants = product.variants.filter((variant) => optionName(variant, product));
  return (
    <div className="space-y-1 sm:col-span-2">
      <span className="text-[11px] font-bold text-codiq-text-muted">
        {t("orders.board.product")}
      </span>
      <div className="flex gap-2">
        <span className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-codiq-accent-soft px-3 py-2 text-sm font-bold text-codiq-accent-hover">
          <span className="truncate">{product.name}</span>
          <IconButton
            icon={X}
            data-testid="orders-board-product-clear"
            label={t("orders.board.clearProduct")}
            onClick={onClear}
          />
        </span>
        {variants.length ? (
          <SelectField
            data-testid="orders-board-variantId"
            aria-label={t("orders.board.variant")}
            value={variantId}
            onChange={(event) => onVariant(event.target.value)}
            className="flex-1"
          >
            <option value="">{t("orders.board.any")}</option>
            {variants.map((variant) => (
              <option key={variant.id} value={variant.id}>
                {variant.name}
              </option>
            ))}
          </SelectField>
        ) : null}
      </div>
    </div>
  );
}

export function ProductFilter({
  storeSlug,
  productId,
  variantId,
  onChange,
}: {
  storeSlug: string;
  productId: string;
  variantId: string;
  onChange: (productId: string, variantId: string) => void;
}) {
  const [needle, setNeedle] = useState("");
  const [picked, setPicked] = useState<Product | null>(null);
  const { found, forbidden } = useProductSearch(storeSlug, picked ? "" : needle);
  // The filters were cleared from outside (the «مسح» button): forget the picked product too.
  useEffect(() => {
    if (!productId) setPicked(null);
  }, [productId]);
  if (forbidden) return null;
  if (picked && productId)
    return (
      <PickedProduct
        product={picked}
        variantId={variantId}
        onVariant={(next) => onChange(productId, next)}
        onClear={() => onChange("", "")}
      />
    );
  return (
    <label className="relative block space-y-1">
      <span className="text-[11px] font-bold text-codiq-text-muted">
        {t("orders.board.product")}
      </span>
      <TextField
        data-testid="orders-board-product-search"
        aria-label={t("orders.board.product")}
        value={needle}
        onChange={(event) => setNeedle(event.target.value)}
        placeholder={t("orders.board.productSearch")}
      />
      {found.length ? (
        <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-codiq-border bg-codiq-surface shadow-lg">
          {found.map((product) => (
            <li key={product.id}>
              <button
                type="button"
                data-testid={`orders-board-product-${product.sku}`}
                onClick={() => {
                  setPicked(product);
                  setNeedle("");
                  onChange(product.id, "");
                }}
                className="block w-full px-3 py-2 text-start text-sm hover:bg-codiq-canvas"
              >
                <span className="font-bold text-codiq-text">{product.name}</span>
                <span className="ms-2 text-[11px] text-codiq-text-muted">{product.sku}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </label>
  );
}
