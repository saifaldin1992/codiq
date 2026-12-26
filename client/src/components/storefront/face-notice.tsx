/**
 * ق-483, ق-514 — the store's own data (name, logo, payment methods), or its categories, did not
 * arrive: said above whatever page is open, with another try. The two pages that cannot be drawn
 * without the first say so themselves (StoreFaceWait): the home page, and a guest's checkout.
 */
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useStorefront } from "@/components/StorefrontProvider";
import { t } from "@/i18n";

export function FaceNotice() {
  const { slug, config, customer, faceProblem, retryFace, categoriesUnread } = useStorefront();
  const [location] = useLocation();
  const home = `/store/${slug}`;
  const said = location === home || (location === `${home}/checkout` && !customer);
  const face = faceProblem === "failed" && !config;
  if (face ? said : !categoriesUnread || faceProblem) return null;
  return (
    <div
      className="mb-5 flex flex-wrap items-center gap-3"
      data-testid={face ? "store-face-notice" : "store-categories-notice"}
    >
      <Notice tone="danger">
        {t(face ? "storefront.loadFailed" : "storefront.categoriesFailed")}
      </Notice>
      <Button type="button" variant="outline" size="sm" onClick={retryFace}>
        {t("net.retry")}
      </Button>
    </div>
  );
}
