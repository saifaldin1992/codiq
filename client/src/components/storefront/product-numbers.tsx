/** ق-537 — «باقي ٣ قطع» and «بيع منه ٢٥ قطعة», on a card and on the product's page. */
import "@/i18n/for-product-numbers";
import { useEffect, useState } from "react";
import type { ProductNumbers as Numbers } from "@shared/storefront/product-numbers";
import { countedNoun } from "@shared/text/counted-noun";
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import { numbersOf } from "@/lib/product-numbers";

function pieces(count: number) {
  const forms = {
    one: t("productNumbers.one"),
    two: t("productNumbers.two"),
    few: t("productNumbers.few"),
    many: t("productNumbers.many"),
  };
  const { number, noun } = countedNoun(count, forms, num);
  return number ? `${number} ${noun}` : noun;
}

type Props = { slug: string; productId: string; variantId?: string | null; className: string };

export default function ProductNumbers({ slug, productId, variantId, className }: Props) {
  const [numbers, setNumbers] = useState<Numbers | null>(null);
  useEffect(() => {
    let shown = true;
    void numbersOf(slug, productId).then((answer) => shown && setNumbers(answer));
    return () => {
      shown = false;
    };
  }, [slug, productId]);
  if (!numbers) return null;
  const option = variantId ? numbers.options.find((one) => one.id === variantId) : null;
  const left = option ? option.left : numbers.left;
  if (left === null && numbers.sold === null) return null;
  return (
    <p data-testid="product-numbers" className={className}>
      {left === null ? null : (
        <span className="font-bold text-codiq-danger-hover">
          {t("productNumbers.left", { pieces: pieces(left) })}
        </span>
      )}
      {left === null || numbers.sold === null ? null : " · "}
      {numbers.sold === null ? null : t("productNumbers.sold", { pieces: pieces(numbers.sold) })}
    </p>
  );
}
