import { useEffect, useState } from "react";
import { Link } from "wouter";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import { storefrontApi, type RelatedProduct } from "@/lib/storefront-api";

/** ق-200 «عناصر قد تعجبك» — siblings, with no evidence claimed (that is BoughtTogether's job). */
export function RelatedRail({ slug, productId }: { slug: string; productId: string }) {
  const [items, setItems] = useState<RelatedProduct[]>([]);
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
            <Link
              href={`/store/${slug}/products/${item.productId}`}
              className="block h-full rounded-2xl border border-[var(--storefront-border)] bg-[var(--storefront-surface)] p-3 transition hover:shadow-md"
            >
              <div className="grid aspect-square place-items-center overflow-hidden rounded-xl bg-[var(--storefront-accent-soft)]">
                {item.imageId ? (
                  <img
                    src={storefrontApi.imageUrl(slug, item.productId, item.imageId)}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </div>
              <p className="mt-2 line-clamp-2 text-center text-sm font-bold text-[var(--storefront-text)]">
                {item.name}
              </p>
              <p className="mt-0.5 text-center text-sm font-black tabular-nums text-[var(--storefront-accent)]">
                {iqd(item.priceIqd)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
