/** ق-481: the product's small picture beside its line, so the packer knows it at a glance. */
import { useState } from "react";
import { Package } from "lucide-react";
import type { OrderLine } from "./shared";

export function LinePicture({ storeSlug, item }: { storeSlug: string; item: OrderLine }) {
  const [missing, setMissing] = useState(false);
  const products = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/catalog/products`;
  return (
    <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-codiq-accent-soft text-codiq-accent-hover">
      {item.productId && item.imageId && !missing ? (
        <img
          loading="lazy"
          src={`${products}/${item.productId}/images/${item.imageId}?v=thumb`}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setMissing(true)}
        />
      ) : (
        <Package className="h-5 w-5" aria-hidden />
      )}
    </div>
  );
}
