import { useEffect } from "react";
import { useLocation } from "wouter";
import { t } from "@/i18n";

/**
 * `index.html` now carries the PUBLIC marketing title, because `/` is the page
 * the world links to and nothing was updating `document.title` at all. The
 * dashboards are a different product surface, so this keeps their tab honest —
 * the marketing title stays the default for `/` and anything unlisted. A store's
 * tab carries the store's name: store-title.ts writes it (ق-483).
 */
const ROUTE_TITLES: [RegExp, string][] = [
  [/^\/platform(\/|$)/, t("title.owner")],
  [/^\/merchant(\/|$)/, t("title.merchant")],
  [/^\/staff(\/|$)/, t("title.staff")],
  [/^\/signup(\/|$)/, t("title.signup")],
  [/^\/pricing$/, t("title.pricing")],
  [/^\/market(\/|$)/, t("title.market")],
];
const DEFAULT_TITLE = t("title.default");

export function useDocumentTitle() {
  const [location] = useLocation();
  useEffect(() => {
    if (location.startsWith("/store/")) return;
    document.title = ROUTE_TITLES.find(([pattern]) => pattern.test(location))?.[1] ?? DEFAULT_TITLE;
  }, [location]);
}
