/**
 * ق-386 — the governorates the store delivers to. A failure leaves none: the page still shows the
 * saved addresses, and checkout answers honestly if the store cannot reach the shopper.
 */
import { useEffect, useState } from "react";
import type { DeliveryArea } from "@/lib/storefront-api";
import { storefrontApi } from "@/lib/storefront-api";

export function useDeliveryAreas(slug: string, wanted = true) {
  const [areas, setAreas] = useState<DeliveryArea[]>([]);
  const [loadingAreas, setLoadingAreas] = useState(true);
  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    void (async () => {
      try {
        const result = await storefrontApi.deliveryAreas(slug);
        if (!cancelled) setAreas(result.areas);
      } catch {
        if (!cancelled) setAreas([]);
      } finally {
        if (!cancelled) setLoadingAreas(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, wanted]);
  return { areas, loadingAreas };
}
