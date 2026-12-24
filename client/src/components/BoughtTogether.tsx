/**
 * CD-4 «يُشترى معه عادة».
 *
 * The section is ABSENT when nothing clears the bar, not empty and not padded.
 * A shopper who is shown one coincidence dressed as a habit learns the whole
 * strip is noise, and then the genuine recommendations are worth nothing either.
 *
 * Each card carries how many orders the pairing rests on. That number is what
 * makes «عادة» a claim rather than a decoration — and it lets a shopper weigh a
 * pairing seen in three orders differently from one seen in ninety.
 */
import { useEffect, useState } from "react";
import { RailCard } from "@/components/storefront/rail-card";
import { t } from "@/i18n";
import { storefrontApi, type RailProduct } from "@/lib/storefront-api";
import { numberFormat as money } from "@/lib/locale";

type Recommendation = RailProduct & { ordersTogether: number };

export function BoughtTogether({ slug, productId }: { slug: string; productId: string }) {
  const [items, setItems] = useState<Recommendation[] | null>(null);

  useEffect(() => {
    let alive = true;
    void storefrontApi
      .recommendations(slug, productId)
      .then((data) => {
        if (alive) setItems(data.recommendations);
      })
      // A failed recommendation strip must never break a product page: the page
      // sells, this only suggests.
      .catch(() => {
        if (alive) setItems([]);
      });
    return () => {
      alive = false;
    };
  }, [slug, productId]);

  if (!items || items.length === 0) return null;

  return (
    <section className="space-y-3" aria-labelledby="bought-together-heading">
      <h2 id="bought-together-heading" className="text-lg font-black text-[var(--storefront-text)]">
        يُشترى معه عادة
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => (
          <li key={item.productId}>
            <RailCard slug={slug} item={item}>
              {/* The evidence, not just the claim. */}
              <p className="mt-0.5 text-[11px] text-[var(--storefront-muted)]">
                {t("storefront.together.orders", { n: money.format(item.ordersTogether) })}
              </p>
            </RailCard>
          </li>
        ))}
      </ul>
    </section>
  );
}
