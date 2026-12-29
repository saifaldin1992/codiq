/**
 * The storefront's product grid with its add-to-cart button: the catalog page and the campaign
 * page (م-7) both show it, so the notice, the error and the pixel event live in one place.
 */
import { useState } from "react";
import { ProductCard } from "@/components/ProductCard";
import { useStorefront } from "@/components/StorefrontProvider";
import { errorMessage, type StorefrontProduct, storefrontApi } from "@/lib/storefront-api";
import { trackAddToCart } from "@/lib/storefront-pixels";
import { t } from "@/i18n";

export function ProductGrid({ slug, products }: { slug: string; products: StorefrontProduct[] }) {
  const { setCart, setNotice } = useStorefront();
  const [adding, setAdding] = useState<string | null>(null);
  const add = async (productId: string) => {
    setAdding(productId);
    try {
      setCart((await storefrontApi.addCartItem(slug, productId, 1)).cart);
      setNotice(t("campaign.added"));
      const product = products.find((row) => row.id === productId);
      if (product) trackAddToCart(product.minPriceIqd ?? product.priceIqd, productId);
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setAdding(null);
    }
  };
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
      {products.map((product) => (
        <ProductCard
          key={product.id}
          slug={slug}
          product={product}
          adding={adding === product.id}
          onAdd={(id) => void add(id)}
        />
      ))}
    </div>
  );
}
