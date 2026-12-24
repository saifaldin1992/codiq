/**
 * ق-482 — a store's pages wear the stores' own colours (theme-store.css), not Codiq's. The class
 * is on <html>, because dialogs, menus and toasts are drawn straight under <body>; it is put
 * there before the page is first painted, and taken off on the way out of the store.
 */
import { useLayoutEffect } from "react";
import { useLocation } from "wouter";

const STORE_PAGE = /^\/store\/[^/]+/;

export function useStoreColours() {
  const [location] = useLocation();
  const inStore = STORE_PAGE.test(location);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("store-colours", inStore);
  }, [inStore]);
}
