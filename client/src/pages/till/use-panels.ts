/** ق-520 — the panels opened from the till's top line, one at a time. */
import { useState } from "react";
import { useLocation } from "wouter";

/** ق-555: a page opened from the till goes back to it, so «خروج» never leads to that page. */
export const FROM_TILL = { fromTill: true };
type DeskPage = "return" | "close";
type Panel = "leave" | DeskPage;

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

type Needs = {
  slug: string;
  isEmployee: boolean;
  offline: boolean;
  cart: unknown[];
  focusScan: () => void;
};

export function useTillPanels({ slug, isEmployee, offline, cart, focusScan }: Needs) {
  const [here, navigate] = useLocation();
  const [panel, openPanel] = useState<Panel | null>(null);
  const goTo = (page: DeskPage) => navigate(`${here}/${page}`, { state: FROM_TILL });
  const leave = () => leaveTill(slug, isEmployee);
  return {
    panel,
    openPanel,
    closePanel() {
      openPanel(null);
      focusScan();
    },
    leave,
    /** These pages need a connection; without one the cashier is told so here. */
    openDesk: (page: DeskPage) => (offline ? openPanel(page) : goTo(page)),
    goTo,
    /** A sale still in the cart is told first. */
    askToLeave: () => (cart.length ? openPanel("leave") : leave()),
  };
}
