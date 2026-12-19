/**
 * ت-7 — the web app manifest of the shopper app this page belongs to: the market's, or one
 * store's own. Linked only while that app's frame is on screen, so the landing and the
 * dashboards stay plain pages a phone never offers to install.
 */
import { useEffect } from "react";

export function useWebManifest(href: string) {
  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = href;
    document.head.appendChild(link);
    return () => link.remove();
  }, [href]);
}
