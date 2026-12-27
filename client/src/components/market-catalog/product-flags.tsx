import { t } from "@/i18n";
import { iqd, num } from "@/lib/locale";
import type { Row } from "./types";

const LINE = "text-xs font-semibold text-codiq-warning";

export const priceLine = ({ priceIqd, compareAtPriceIqd }: Row) =>
  [iqd(priceIqd), compareAtPriceIqd && t("marketCatalog.before", { price: num(compareAtPriceIqd) })]
    .filter(Boolean)
    .join(" · ");

/** ق-542: why a product of his is not in the market, and one that may be there twice. */
export function ProductFlags({ row }: { row: Row }) {
  return (
    <>
      {row.hasPicture ? null : (
        <p className={LINE} data-testid={`market-catalog-bare-${row.id}`}>
          {t("marketCatalog.noPicture")}
        </p>
      )}
      {row.sharesName ? (
        <p className={LINE} data-testid={`market-catalog-twin-${row.id}`}>
          {t("marketCatalog.sameName")}
        </p>
      ) : null}
    </>
  );
}
