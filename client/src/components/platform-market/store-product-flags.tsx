import { t } from "@/i18n";
import { num } from "@/lib/locale";

/** ق-542: of a store's products on sale, those the owner should look at before he answers it. */
export function StoreProductFlags({ bare, twins }: { bare: number; twins: number }) {
  const words = [
    bare ? t("platformMarket.bare", { count: num(bare) }) : null,
    twins ? t("platformMarket.twins", { count: num(twins) }) : null,
  ].filter(Boolean);
  if (!words.length) return null;
  return (
    <p
      className="text-xs font-semibold text-codiq-warning"
      data-testid="platform-market-product-flags"
    >
      {words.join(" · ")}
    </p>
  );
}
