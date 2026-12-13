/**
 * Ideas study ك-3 — the brand a product is under, chosen on its card in «جميع المنتجات». It saves
 * as soon as it changes (its own endpoint, like the cost beside it), so it never waits on the
 * editor's «حفظ». With no brands in the store yet, it stays out of the way.
 */
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { fetchBrands, putProductBrand, type StoreBrand } from "@/lib/store-brands";
import { notifyDone } from "@/lib/notify";

export function ProductBrandField({
  base,
  product,
}: {
  /** The catalog's API base, `/api/merchant/stores/<slug>/catalog`. */
  base: string;
  product: { id: string; brand?: { id: string; name: string } | null };
}) {
  const storeBase = base.replace(/\/catalog$/, "");
  const [brands, setBrands] = useState<StoreBrand[]>([]);
  const [chosen, setChosen] = useState(product.brand?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetchBrands(storeBase)
      .then((rows) => live && setBrands(rows))
      .catch(() => live && setBrands([]));
    return () => {
      live = false;
    };
  }, [storeBase]);
  if (!brands.length) return null;

  async function choose(brandId: string) {
    const before = chosen;
    setChosen(brandId);
    setBusy(true);
    setFailure(null);
    try {
      await putProductBrand(storeBase, product.id, brandId || null);
      notifyDone(t("brands.product.saved"));
    } catch (error) {
      setChosen(before);
      setFailure(error instanceof Error ? error.message : t("brands.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <label className="mt-3 block text-right">
      <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
        {t("brands.product.label")}
      </span>
      <select
        data-testid="product-brand"
        value={chosen}
        disabled={busy}
        onChange={(event) => void choose(event.target.value)}
        className="w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3.5 py-2.5 text-sm"
      >
        <option value="">{t("brands.product.none")}</option>
        {brands.map((brand) => (
          <option key={brand.id} value={brand.id}>
            {brand.name}
          </option>
        ))}
      </select>
      {failure ? (
        <span role="alert" className="mt-1 block text-xs font-bold text-codiq-danger">
          {failure}
        </span>
      ) : null}
    </label>
  );
}
