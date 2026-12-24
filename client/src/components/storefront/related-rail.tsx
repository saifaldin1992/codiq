import { useEffect, useState } from "react";
import { RailCard } from "@/components/storefront/rail-card";
import { t } from "@/i18n";
import { storefrontApi, type RailProduct } from "@/lib/storefront-api";

/** ق-200 «عناصر قد تعجبك» — siblings, with no evidence claimed (that is BoughtTogether's job). */
export function RelatedRail({ slug, productId }: { slug: string; productId: string }) {
  const [items, setItems] = useState<RailProduct[]>([]);
  useEffect(() => {
    let alive = true;
    storefrontApi
      .related(slug, productId)
      .then((data) => {
        if (alive) setItems(data.related);
      })
      .catch(() => {
        if (alive) setItems([]);
      });
    return () => {
      alive = false;
    };
  }, [slug, productId]);
  if (!items.length) return null;
  return (
    <section className="space-y-3" aria-labelledby="related-heading" data-testid="related-products">
      <h2 id="related-heading" className="text-lg font-black text-[var(--storefront-text)]">
        {t("storefront.related")}
      </h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {items.map((item) => (
          <li key={item.productId}>
            <RailCard slug={slug} item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
