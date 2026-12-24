/**
 * ق-251, ق-486: what the menu needs to know of the store on screen, in one read of its services:
 * the platform's word on each capability («قريباً» / «تحت الصيانة» / «موقوفة»), said beside its
 * entry before a click lands on a 423, and which of the menu's groups are open to it.
 */
import { useEffect, useState } from "react";
import type { NavGroup } from "@/config/nav-types";
import { merchantMenu } from "@/config/merchant-nav";
import { optional } from "@/lib/net";

type Availability = Record<string, { state: string; label: string }>;
type Opens = Partial<Record<NonNullable<NavGroup["needs"]>, boolean>>;
type ServicesPayload = {
  services?: { capabilities: { code: string; state: string; label: string }[] }[];
  menu?: Opens;
} | null;
type StoreMenu = { groups: NavGroup[]; availability: Availability };

const shown = (opens: Opens) =>
  merchantMenu.groups.filter((group) => !group.needs || opens[group.needs]);
const PLAIN: StoreMenu = { groups: shown({}), availability: {} };

export function useStoreMenu(storeSlug?: string): StoreMenu {
  const [menu, setMenu] = useState(PLAIN);
  useEffect(() => {
    if (!storeSlug) return setMenu(PLAIN);
    let cancelled = false;
    const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/services`;
    void optional<ServicesPayload>(url).then((payload) => {
      if (cancelled || !payload?.services) return;
      const availability: Availability = {};
      for (const service of payload.services)
        for (const { code, state, label } of service.capabilities)
          availability[code] = { state, label };
      setMenu({ groups: shown(payload.menu ?? {}), availability });
    });
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);
  return menu;
}
