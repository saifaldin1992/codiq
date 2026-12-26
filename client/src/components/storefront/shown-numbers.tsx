/** ق-537 — the numbers of a product, brought only where the merchant shows them. */
import { lazy, Suspense } from "react";
import { useStorefront } from "@/components/StorefrontProvider";

const ProductNumbers = lazy(() => import("./product-numbers"));

export function ShownNumbers(props: {
  productId: string;
  variantId?: string | null;
  className: string;
}) {
  const { slug, config } = useStorefront();
  if (!config?.productNumbers) return null;
  return (
    <Suspense fallback={null}>
      <ProductNumbers slug={slug} {...props} />
    </Suspense>
  );
}
