/**
 * Ideas study ك-2 — a variant's colour swatch: the dot the product pages draw on a picker
 * button, and the merchant's field that sets it (a switch, then a colour input).
 */
import { t } from "@/i18n";

/** A small filled circle; nothing when the variant has no swatch. */
export function SwatchDot({ color }: { color?: string | null }) {
  if (!color) return null;
  return (
    <span
      aria-hidden="true"
      data-swatch={color}
      style={{ backgroundColor: color }}
      className="ml-1.5 inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-codiq-border-strong align-middle"
    />
  );
}

/** A fresh swatch starts at the theme's accent (a #rrggbb token): the picker opens on a colour. */
function firstPick(): string | null {
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--codiq-accent");
  return /^#[0-9a-f]{6}$/i.test(accent.trim()) ? accent.trim().toLowerCase() : null;
}

/** The merchant's swatch field: off means no swatch (null), on picks a colour. */
export function SwatchField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
      <label className="flex items-center gap-2 text-sm font-bold text-codiq-text-secondary">
        <input
          type="checkbox"
          data-testid="variant-swatch-on"
          checked={value !== null}
          onChange={(event) => onChange(event.target.checked ? firstPick() : null)}
          className="h-4 w-4 accent-codiq-accent"
        />
        {t("variants.swatchOn")}
      </label>
      {value !== null ? (
        <input
          type="color"
          data-testid="variant-swatch"
          aria-label={t("variants.swatch")}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-14 cursor-pointer rounded-lg border border-codiq-border-strong bg-codiq-surface"
        />
      ) : null}
    </div>
  );
}
