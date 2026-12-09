/**
 * Phase 33 (ق-279) — the merchant's hand-picked collections on his front page, one rail each,
 * in his order and under his titles. The products come through the catalog route, so a card
 * here is the same card as on every other rail, and a hidden product is already gone.
 */
import { useEffect, useState } from "react";
import { ProductRail } from "@/components/ProductRail";
import { storefrontApi, type StorefrontProduct } from "@/lib/storefront-api";

const RAIL_SIZE = 8;

interface Rail {
  id: string;
  title: string;
  products: StorefrontProduct[];
}

export function StoreCollectionRails({
  slug,
  adding,
  onAdd,
}: {
  slug: string;
  adding: string | null;
  onAdd: (productId: string) => void;
}) {
  const [rails, setRails] = useState<Rail[]>([]);
  useEffect(() => {
    let cancelled = false;
    storefrontApi
      .collections(slug)
      .then(({ collections }) =>
        Promise.all(
          collections.map(async (collection) => ({
            ...collection,
            products: (
              await storefrontApi.listProducts(slug, {
                collectionId: collection.id,
                limit: RAIL_SIZE,
              })
            ).products,
          }))
        )
      )
      .then((loaded) => {
        if (!cancelled) setRails(loaded);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [slug]);
  return (
    <>
      {rails.map((rail) => (
        <ProductRail
          key={rail.id}
          testId="home-collection-rail"
          slug={slug}
          title={rail.title}
          products={rail.products}
          adding={adding}
          onAdd={onAdd}
        />
      ))}
    </>
  );
}
