/** ق-483 — what this storefront page is called, for the browser tab, while it is open. */
import { useEffect } from "react";
import { useStorefront } from "@/components/StorefrontProvider";

export function usePageName(name: string | null | undefined) {
  const { setPageName } = useStorefront();
  useEffect(() => {
    setPageName(name || null);
    return () => setPageName(null);
  }, [name, setPageName]);
}
