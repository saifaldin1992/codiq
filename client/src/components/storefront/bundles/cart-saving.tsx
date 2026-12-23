/**
 * Ideas study م-4 — the saving the shopper's cart holds through its bundles, read from the
 * server (the same function the checkout runs under its lock) each time the cart changes. The
 * cart and the checkout show it as one line per bundle and take it off their totals.
 */
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { fetchCartBundles, type CartBundles } from "@/lib/bundles";
import type { Cart } from "@/lib/storefront-api";
import { formatIqd } from "@/lib/storefront-api";

const NONE: CartBundles = { bundles: [], totalIqd: 0 };

/** `asked` grows when the saving is to be read again for the same cart. */
export function useCartBundleSaving(slug: string, cart: Cart | null, asked = 0) {
  const [saving, setSaving] = useState<CartBundles>(NONE);
  // What the saving depends on: the lines, their quantities and prices — not the cart's identity.
  const key = (cart?.items ?? [])
    .map((item) => `${item.id}:${item.quantity}:${item.priceSnapshotIqd}`)
    .join(",");
  useEffect(() => {
    let live = true;
    if (!key) {
      setSaving(NONE);
      return;
    }
    fetchCartBundles(slug)
      .then((found) => live && setSaving(found))
      // advisory only: without it the page shows the plain total and the checkout still applies it
      .catch(() => live && setSaving(NONE));
    return () => {
      live = false;
    };
  }, [slug, key, asked]);
  return saving;
}

/** One line per bundle the cart holds; `look` matches the summary it sits in (a cart `<dl>`). */
export function BundleSavingLines({
  saving,
  look,
}: {
  saving: CartBundles;
  look: "cart" | "checkout";
}) {
  const Label = look === "cart" ? "dt" : "span";
  const Amount = look === "cart" ? "dd" : "strong";
  const tone = look === "cart" ? "text-[var(--storefront-accent)]" : "text-codiq-deep-positive";
  return (
    <>
      {saving.bundles.map((entry) => (
        <div
          key={entry.bundleId}
          data-testid="cart-bundle-saving"
          className={`flex justify-between ${tone}`}
        >
          <Label>
            {entry.count > 1
              ? t("bundles.cart.lineCount", { name: entry.name, count: entry.count })
              : t("bundles.cart.line", { name: entry.name })}
          </Label>
          <Amount className="font-bold tabular-nums">
            -{t("bundles.unitPrice", { price: formatIqd.format(entry.discountIqd) })}
          </Amount>
        </div>
      ))}
    </>
  );
}
