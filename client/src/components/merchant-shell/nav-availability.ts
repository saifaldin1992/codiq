/**
 * ق-251: the menu carries availability badges — one read of the services view per store, then
 * each leaf shows «قريباً» / «تحت الصيانة» / «موقوفة» beside what the platform closed, before a
 * click lands on a 423. (Moved out of the dashboard shell unchanged.)
 */
import { useEffect, useState } from "react";
import { optional } from "@/lib/net";

type NavAvailability = Record<string, { state: string; label: string }>;
type ServicesPayload = {
  services?: { capabilities: { code: string; state: string; label: string }[] }[];
} | null;

export function useNavAvailability(storeSlug?: string) {
  const [availability, setAvailability] = useState<NavAvailability>({});
  useEffect(() => {
    if (!storeSlug) {
      setAvailability({});
      return;
    }
    let cancelled = false;
    const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/services`;
    void optional<ServicesPayload>(url).then((payload) => {
      if (cancelled || !payload?.services) return;
      const next: NavAvailability = {};
      for (const service of payload.services)
        for (const capability of service.capabilities)
          next[capability.code] = { state: capability.state, label: capability.label };
      setAvailability(next);
    });
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);
  return availability;
}
