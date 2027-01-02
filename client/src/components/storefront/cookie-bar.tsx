/**
 * The consent bar, brought only when it has something to ask: a store with ad pixels, and a
 * shopper who has not answered. A bar that did not arrive asks at the next visit, and until then
 * no pixel loads.
 */
import { lazy, Suspense } from "react";
import { useStorefront } from "@/components/StorefrontProvider";

type Bar = typeof import("./cookie-consent");
const CookieConsent = lazy<Bar["default"]>(() =>
  import("./cookie-consent").catch(() => ({ default: () => <></> }))
);

export function CookieBar() {
  const { consentPending, answerConsent, config } = useStorefront();
  if (!consentPending) return null;
  return (
    <Suspense fallback={null}>
      <CookieConsent orders={config?.pixels?.ordersToMeta === true} onAnswer={answerConsent} />
    </Suspense>
  );
}
