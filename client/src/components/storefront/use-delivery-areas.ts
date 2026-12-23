/**
 * ق-386 — the governorates the store delivers to. ق-464: a list that did not arrive is said as
 * that, with another try — never read as «the store delivers nowhere».
 */
import { useCallback, useEffect, useState } from "react";
import type { DeliveryArea } from "@/lib/storefront-api";
import { storefrontApi } from "@/lib/storefront-api";

type Known = { areas: DeliveryArea[]; status: "loading" | "ready" | "failed" };

export function useDeliveryAreas(slug: string, wanted = true) {
  const [{ areas, status }, setKnown] = useState<Known>({ areas: [], status: "loading" });
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    // A second reading (a retry, a fee that moved) keeps what is on the page until it answers.
    setKnown((known) => ({ ...known, status: known.areas.length ? "ready" : "loading" }));
    storefrontApi.deliveryAreas(slug, asked ? { cache: "reload" } : undefined).then(
      (found) => live && setKnown({ areas: found.areas, status: "ready" }),
      () =>
        live && setKnown((known) => (known.areas.length ? known : { areas: [], status: "failed" }))
    );
    return () => {
      live = false;
    };
  }, [slug, wanted, asked]);
  const loadAreas = useCallback(() => setAsked((times) => times + 1), []);
  return {
    areas,
    loadingAreas: status === "loading",
    areasFailed: status === "failed",
    loadAreas,
  };
}
export type DeliveryAreas = ReturnType<typeof useDeliveryAreas>;
