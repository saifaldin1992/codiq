/**
 * Ideas study م-2 — the store's own colour and font over the whole storefront. A <style> after
 * the platform's palette overrides its variables, by day and by night, so every button, badge,
 * dialog and toast takes the store's colour without a component knowing; leaving the store
 * (or a store with no theme) removes it. The colour maths loads only for a store that has one.
 */
import { useEffect } from "react";
import type { StoreFont } from "@shared/storefront/theme";

export function StorefrontTheme({ theme }: { theme?: { accent?: string; font?: StoreFont } }) {
  const accent = theme?.accent;
  const font = theme?.font;
  useEffect(() => {
    if (!accent && !font) return;
    const style = document.createElement("style");
    style.dataset.storeTheme = "";
    let live = true;
    void import("@/lib/store-theme").then(({ loadStoreFont, themeStylesheet }) => {
      if (!live) return;
      if (font) loadStoreFont(font);
      style.textContent = themeStylesheet({ accent, font });
      document.head.appendChild(style);
    });
    return () => {
      live = false;
      style.remove();
    };
  }, [accent, font]);
  return null;
}
