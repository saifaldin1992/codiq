/** ق-135 — the till without a mouse: F2 or Ctrl+Enter takes the money, Esc closes or clears. */
import { useEffect } from "react";
import type { TillView } from "./use-till";

/** What the key closes on the panel now open; false when no panel owns the keyboard. */
function closePanel(till: TillView, key: string): (() => void) | "nothing" | false {
  if (till.done) return key === "Escape" || key === "F2" ? till.newSale : "nothing";
  if (till.revoked) return "nothing";
  if (till.queueOpen) return key === "Escape" ? till.closeQueue : "nothing";
  if (till.panel) return key === "Escape" ? till.closePanel : "nothing";
  // The panel owns its keys: Enter lives on the received input, Esc closes.
  if (till.payment) return key === "Escape" ? till.closePayment : "nothing";
  // The chooser opened from «تغيير الجهاز» has a device behind it, so Esc
  // may dismiss it; the first-run chooser (no device yet) may not be skipped.
  if (till.choosing && till.device && key === "Escape") return till.closeChooser;
  return false;
}

export function useTillKeys(till: TillView) {
  // Registered every render so the handler always sees fresh state — the
  // listener is one function, re-attaching it is cheaper than a stale closure.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const close = closePanel(till, event.key);
      if (close === "nothing") return;
      const act =
        close ||
        (event.key === "F2" || (event.key === "Enter" && event.ctrlKey)
          ? till.openPayment
          : event.key === "Escape"
            ? till.clearSearch
            : null);
      if (!act) return;
      event.preventDefault();
      act();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
}
