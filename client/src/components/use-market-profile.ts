/** What «ظهوري بالسوق» shows: the store's market profile as saved, as written, and the places. */
import { useCallback, useEffect, useState } from "react";
import { dashboardCall as call, failureText } from "@/lib/dashboard-api";
import { type Draft, draftOf } from "./market-profile-draft";
import type { Geography, Profile } from "./market-profile-types";

export function useMarketProfile(base: string | null) {
  const [data, setData] = useState<Profile | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [geo, setGeo] = useState<Geography | null>(null);
  const [unread, setUnread] = useState<string | null>(null);
  const accept = useCallback((next: Profile) => {
    setData(next);
    setDraft(draftOf(next.profile));
  }, []);
  /** Both are needed: the form's governorate and town come from the places. */
  const open = useCallback(() => {
    if (!base) return;
    setUnread(null);
    Promise.all([call<Profile>(base), call<Geography>("/api/market/geo")])
      .then(([profile, places]) => {
        setGeo(places);
        accept(profile);
      })
      .catch((error: unknown) => setUnread(failureText(error)));
  }, [base, accept]);
  useEffect(open, [open]);
  return { data, setData, draft, setDraft, geo, accept, unread, open };
}
