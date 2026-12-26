/** ق-520 — the panels opened from the till's top line, one at a time. */
import { useState } from "react";

type Panel = "leave";

/**
 * Back the way he CAME, not to a hardcoded dashboard: the till serves merchants AND staff
 * (pos.sell), and their dashboards are different routes. history.back() returns each to his own;
 * opened from a bookmark, his own dashboard by who he is.
 */
function leaveTill(slug: string, isEmployee: boolean) {
  if (window.history.length > 1) return window.history.back();
  const whose = isEmployee ? "staff" : "merchant";
  window.location.assign(`/${whose}/stores/${encodeURIComponent(slug)}/dashboard`);
}

type Needs = { slug: string; isEmployee: boolean; cart: unknown[]; focusScan: () => void };

export function useTillPanels({ slug, isEmployee, cart, focusScan }: Needs) {
  const [panel, openPanel] = useState<Panel | null>(null);
  const leave = () => leaveTill(slug, isEmployee);
  return {
    panel,
    openPanel,
    closePanel() {
      openPanel(null);
      focusScan();
    },
    leave,
    /** A sale still in the cart is told first. */
    askToLeave: () => (cart.length ? openPanel("leave") : leave()),
  };
}
