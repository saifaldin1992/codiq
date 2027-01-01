/** One product on the grid: a button when it has one variant, a card of them when it has more. */
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { iqd } from "@/lib/locale";
import { type CatalogProduct, type CatalogVariant, money, priceNow } from "./shared";
import type { TillView } from "./use-till";

export function ProductCard({
  product,
  onAdd,
}: {
  product: CatalogProduct;
  onAdd: TillView["addLine"];
}) {
  const multi = product.variants.length > 1;
  if (!multi) {
    const variant = product.variants[0]!;
    return (
      <button
        type="button"
        data-testid={`till-add-${variant.id}`}
        onClick={() => onAdd(product, variant)}
        className="rounded-2xl border border-codiq-border bg-codiq-surface p-4 text-start transition hover:border-codiq-accent focus-visible:border-codiq-accent focus-visible:outline-none"
      >
        <p className="mb-1 line-clamp-2 text-sm font-bold">{product.name}</p>
        <p className="mb-3 text-[11px] text-codiq-text-muted" dir="ltr">
          {variant.sku}
        </p>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold tabular-nums text-codiq-accent-strong">
            {iqd(priceNow(product, variant))}
          </span>
          {variant.stockQuantity <= 0 ? (
            <Badge tone="danger">نفد</Badge>
          ) : (
            <Badge tone="neutral" className="tabular-nums">
              {money.format(variant.stockQuantity)}
            </Badge>
          )}
        </div>
      </button>
    );
  }
  return (
    <Card look="sm line">
      <p className="mb-1 line-clamp-2 text-sm font-bold">{product.name}</p>
      <p className="mb-3 text-[11px] text-codiq-text-muted" dir="ltr">
        {product.sku}
      </p>
      <div className="space-y-1.5">
        {product.variants.map((variant) => (
          <VariantRow
            key={variant.id}
            variant={variant}
            price={priceNow(product, variant)}
            onAdd={() => onAdd(product, variant)}
          />
        ))}
      </div>
    </Card>
  );
}

type RowProps = { variant: CatalogVariant; price: number; onAdd: () => void };

function VariantRow({ variant, price, onAdd }: RowProps) {
  return (
    <button
      type="button"
      data-testid={`till-add-${variant.id}`}
      onClick={onAdd}
      className="flex w-full items-center justify-between gap-2 rounded-xl bg-codiq-surface-sunken px-3 py-2 text-start transition hover:bg-codiq-accent-soft focus-visible:bg-codiq-accent-soft focus-visible:outline-none"
    >
      <span className="min-w-0 truncate text-xs font-semibold">{variant.name}</span>
      <span className="flex shrink-0 items-center gap-2">
        <span className="text-xs font-bold tabular-nums text-codiq-accent-strong">
          {money.format(price)}
        </span>
        {variant.stockQuantity <= 0 ? (
          <Badge tone="danger">نفد</Badge>
        ) : (
          <span className="rounded-full px-2.5 py-1 text-[11px] font-bold bg-codiq-surface tabular-nums text-codiq-text-secondary">
            {money.format(variant.stockQuantity)}
          </span>
        )}
      </span>
    </button>
  );
}
