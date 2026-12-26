/** ق-483 — what this storefront page is called, for the browser tab, while it is open. */
import { useEffect } from "react";
import { useStorefront } from "@/components/StorefrontProvider";

/** `whole`: the tab's full title when the merchant wrote it himself (ق-531). */
export function usePageName(name: string | null | undefined, whole?: string | null) {
  const { setPageName } = useStorefront();
  useEffect(() => {
    setPageName(whole ? { whole } : name || null);
    return () => setPageName(null);
  }, [name, whole, setPageName]);
}
