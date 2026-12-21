/**
 * Ideas study م-2 — the store on a phone, in the colour and font being chosen, before they are
 * saved. The palette is set on this frame only (CSS variables inherit), so the dashboard around
 * it keeps the platform's own look.
 */
import type { CSSProperties } from "react";
import { ShoppingBag, ShoppingCart } from "lucide-react";
import { storePalette, type StoreFont } from "@shared/storefront/theme";
import { fontStack } from "@/lib/store-theme";
import { arStoreTheme } from "@/i18n/ar-store-theme";

export function ThemePreview({
  accent,
  font,
  storeName,
}: {
  accent: string | null;
  font: StoreFont;
  storeName: string;
}) {
  const palette = accent ? storePalette(accent)?.day : undefined;
  const style = { ...(palette ?? {}), fontFamily: fontStack(font) } as CSSProperties;
  return (
    <figure className="mx-auto w-full max-w-[260px]">
      <figcaption className="mb-2 text-center text-[11px] font-bold text-codiq-text-muted">
        {arStoreTheme.preview}
      </figcaption>
      <div
        data-testid="theme-preview"
        style={style}
        className="overflow-hidden rounded-[30px] border-[6px] border-codiq-text bg-codiq-canvas shadow-lg"
      >
        <div className="bg-codiq-accent px-3 py-1.5 text-center text-[10px] font-bold text-codiq-on-fill">
          {arStoreTheme["preview.offer"]}
        </div>
        <div className="flex items-center justify-between bg-codiq-surface px-3 py-2.5">
          <span className="text-sm font-bold text-codiq-accent-strong">{storeName}</span>
          <ShoppingCart className="h-4 w-4 text-codiq-accent" />
        </div>
        <div className="space-y-3 p-3">
          <p className="text-lg font-bold leading-7 text-codiq-accent-strong">
            {arStoreTheme.sample}
          </p>
          <div className="rounded-2xl bg-codiq-surface p-3 shadow-sm">
            <div className="grid h-24 place-items-center rounded-xl bg-codiq-accent-soft">
              <ShoppingBag className="h-8 w-8 text-codiq-accent-tint" />
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs font-bold text-codiq-text">
                {arStoreTheme["preview.product"]}
              </span>
              <span className="rounded-full bg-codiq-accent-soft px-2 py-0.5 text-[10px] font-bold text-codiq-accent-on-soft">
                {arStoreTheme["preview.badge"]}
              </span>
            </div>
            <p className="mt-1 text-xs text-codiq-text-secondary">
              {arStoreTheme["preview.price"]}
            </p>
            <span className="mt-2 block rounded-xl bg-codiq-accent py-2 text-center text-xs font-bold text-codiq-on-fill">
              {arStoreTheme["preview.add"]}
            </span>
          </div>
        </div>
      </div>
    </figure>
  );
}
