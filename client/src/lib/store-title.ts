/**
 * ق-483 — the browser tab inside a store: «page — store», as the server writes it for a first
 * visit (storefront-seo.service.ts). A page with a name of its own (a product, a category, an
 * order) hands it over with `usePageName`; the others are named here by their address.
 */
import { useEffect } from "react";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";

const NAMED: Partial<Record<string, MessageKey>> = {
  cart: "storefront.title.cart",
  checkout: "storefront.title.checkout",
  track: "storefront.title.track",
  help: "storefront.title.help",
  "account/login": "storefront.title.login",
  "account/register": "storefront.title.register",
  "account/orders": "storefront.title.orders",
  "account/wishlist": "storefront.title.wishlist",
  "account/returns": "storefront.title.returns",
  "account/addresses": "storefront.title.addresses",
  "account/preferences": "storefront.title.preferences",
  "account/messages": "storefront.title.messages",
};

/** `/store/x/cart` → `cart`. */
const pageOf = (location: string) => location.split("/").slice(3).join("/");

/** A page's name, or the whole title when the merchant wrote it (ق-531). */
export type PageName = string | { whole: string } | null;

/** Until the store's own name arrives the tab keeps what the server wrote. */
export function useStoreTitle(location: string, store: string | undefined, name: PageName) {
  useEffect(() => {
    if (!store) return;
    if (name && typeof name === "object") {
      document.title = name.whole;
      return;
    }
    const word = NAMED[pageOf(location)];
    const page = name ?? (word ? t(word) : null);
    document.title = page
      ? t("storefront.title.page", { page, store })
      : t("storefront.title.home", { store });
  }, [location, store, name]);
}
