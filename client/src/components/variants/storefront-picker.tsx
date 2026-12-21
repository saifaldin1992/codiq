/**
 * The store product page's variant picker (Phase 20A): one button per variant with its
 * price, «نفد» when sold out, the variant's colour swatch when it has one (ك-2), and its
 * quantity note («5×5 مل», ع-9).
 */
import { t } from "@/i18n";
import { formatIqd, type ProductVariantOption } from "@/lib/storefront-api";
import { VariantLabel } from "./label";

const BUTTON = "rounded-xl border px-3.5 py-2 text-right text-sm font-bold transition";
const CHOSEN =
  "border-[var(--storefront-accent)] bg-[var(--storefront-accent-soft)] text-codiq-accent-on-soft";
const IDLE =
  "border-[var(--storefront-border)] bg-[var(--storefront-canvas)] text-[var(--storefront-text)]";

export function StorefrontVariantPicker({
  variants,
  selectedId,
  onSelect,
}: {
  variants: ProductVariantOption[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div data-testid="variant-picker" className="mt-6">
      <p className="text-sm font-bold text-[var(--storefront-text)]">{t("variants.pick")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {variants.map((variant) => {
          const selected = variant.id === selectedId;
          const off = variant.isAvailable ? "" : "cursor-not-allowed opacity-50";
          return (
            <button
              key={variant.id}
              type="button"
              data-testid={`variant-option-${variant.sku}`}
              aria-pressed={selected}
              disabled={!variant.isAvailable}
              onClick={() => onSelect(variant.id)}
              className={`${BUTTON} ${selected ? CHOSEN : IDLE} ${off}`}
            >
              <VariantLabel variant={variant} />
              <span className="mr-2 text-xs font-black">
                {t("variants.price", { price: formatIqd.format(variant.priceIqd) })}
              </span>
              {!variant.isAvailable ? (
                <span className="mr-2 rounded-full bg-codiq-warning-soft px-1.5 py-0.5 text-[10px] font-bold text-codiq-warning">
                  {t("variants.soldOut")}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
