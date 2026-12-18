/**
 * The handover field's suggestions (ق-246, led by the store's couriers since ج-10) and, since
 * ع-5, its default: before the parcel is handed over, an empty field starts with the order
 * governorate's default courier, which the merchant may change or clear.
 */
import { useEffect, useState } from "react";
import { type Order, type Scope, api, basePath } from "./shared";

type Names = { couriers: string[]; suggested?: string | null };

export function useCourierSuggestions(
  scope: Scope,
  order: Order | null,
  setCourierName: (update: (current: string) => string) => void
) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const governorate = order?.shippingGovernorate ?? "";
  const handedOver = Boolean(order?.handedOverAt);
  useEffect(() => {
    if (scope.kind !== "merchant") return;
    const near = new URLSearchParams({ governorate });
    api<Names>(`${basePath(scope)}/couriers?${near}`)
      .then((result) => {
        setSuggestions(result.couriers);
        const chosen = result.suggested;
        if (chosen && !handedOver) setCourierName((current) => current || chosen);
      })
      .catch(() => undefined); // suggestions only
  }, [scope, governorate, handedOver, setCourierName]);
  return suggestions;
}
