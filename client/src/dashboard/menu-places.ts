/**
 * Where an address stands in a dashboard's menu (ق-486): the entry that holds it, the name its
 * page carries, and the tab row above it. Everything is read from the menu's one definition, so
 * the side menu, the sheet of sections, the page's head and its tabs cannot disagree.
 */
import type { NavEntry, NavGroup, NavMenu, NavView } from "@/config/nav-types";
import { t } from "@/i18n";

type Place = { group: NavGroup; entry: NavEntry; view: NavView };

const under = (address: string, path: string) => address === path || address.startsWith(`${path}/`);

/** The screen whose path says the most about `address`: an order's own page is «كلّ الطلبات». */
export function placeOf(groups: NavGroup[], address: string): Place | null {
  let best: Place | null = null;
  for (const group of groups)
    for (const entry of group.entries)
      for (const view of [entry, ...(entry.views ?? [])])
        if (under(address, view.path) && view.path.length > (best?.view.path.length ?? 0))
          best = { group, entry, view };
  return best;
}

type DashboardPage = { id: string; label: string; group: string; missing: boolean };
type OrderPage = { kind: "detail" } | { kind: "list"; title: string } | null;

/**
 * The page's name from the menu, else the order page's own (ق-380); `missing` when no page is
 * there. `id` is its section, for the page's icon and the line under its name.
 */
export function dashboardPage(menu: NavMenu, address: string, orders: OrderPage): DashboardPage {
  if (address === menu.home.path) {
    const home = t(menu.home.word);
    return { id: "home", label: home, group: "", missing: false };
  }
  const place = placeOf([...menu.groups, menu.aside], address);
  if (place?.view.path === address) {
    const above = place.view === place.entry ? place.group : place.entry;
    return { id: place.group.id, label: t(place.view.word), group: t(above.word), missing: false };
  }
  if (!orders) return { id: "home", label: t("notFound.title"), group: "", missing: true };
  const label = orders.kind === "detail" ? t("orders.detailPage") : orders.title;
  return { id: "orders", label, group: t("orders.group"), missing: false };
}

/** The tabs above `address`: its whole section's screens, or its entry's views; often none. */
export function tabsAt(menu: NavMenu, address: string): NavView[] {
  const place = placeOf([...menu.groups, menu.aside], address);
  if (place?.view.path !== address) return [];
  const entries = place.group.tabs ? place.group.entries : [place.entry];
  const tabs = entries.flatMap((entry) => [
    { ...entry, word: entry.tab ?? entry.word },
    ...(entry.views ?? []),
  ]);
  return tabs.length > 1 ? tabs : [];
}
