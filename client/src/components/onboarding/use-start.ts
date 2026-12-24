/**
 * PG-8 (ق-76), ق-500 — the first path a new merchant walks. Four of its six steps are read from
 * his actual store, so the card can never claim he did something he has since undone.
 */
import { useCallback, useEffect, useState } from "react";
import { useSearch } from "wouter";
import type { ExampleOrder, MerchantOnboarding, OnboardingStep } from "@shared/merchant/onboarding";
import { useAct } from "@/hooks/useAct";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { optional } from "@/lib/net";
import { notifyDone } from "@/lib/notify";
import { shareStoreLink, STORE_SHARED_EVENT } from "@/lib/store-share";

export type Step = OnboardingStep;
type Draft = NonNullable<MerchantOnboarding["draft"]>;
type Payload = { onboarding: MerchantOnboarding };
type Of = { storeSlug: string; storeName: string; home: string; navigate: (path: string) => void };

/** The example is an address of its own, so a phone's Back button leaves it for the home. */
const EXAMPLE = "?example=order";

/** Where his path stands, and the two marks the card leaves on it. */
function useOnboarding(storeSlug: string) {
  const [state, setState] = useState<MerchantOnboarding | null>(null);
  // A welcome card must never be the reason a dashboard fails to render: it is read in silence.
  const keep = useCallback(async (reading: Promise<Payload | null>) => {
    const payload = await reading;
    if (payload) setState(payload.onboarding);
  }, []);
  const slug = encodeURIComponent(storeSlug);
  const read = useCallback(
    () => keep(optional<Payload>(`/api/merchant/stores/${slug}/onboarding`)),
    [keep, slug]
  );
  const markSeen = useCallback(
    () =>
      keep(
        optional<Payload>(`/api/merchant/stores/${slug}/onboarding/preview-seen`, {
          method: "POST",
        })
      ),
    [keep, slug]
  );
  const dismiss = () =>
    void keep(
      optional<Payload>(`/api/merchant/stores/${slug}/onboarding/dismiss`, { method: "POST" })
    );
  useEffect(() => {
    void read();
    // A share from the home page's own button ticks the step here too (ع-8).
    const reload = () => void read();
    window.addEventListener(STORE_SHARED_EVENT, reload);
    return () => window.removeEventListener(STORE_SHARED_EVENT, reload);
  }, [read]);
  return { state, read, markSeen, dismiss };
}

export function useStart({ storeSlug, storeName, home, navigate }: Of) {
  const { state, read, markSeen, dismiss } = useOnboarding(storeSlug);
  const [failure, setFailure] = useState("");
  const { busy, act } = useAct(setFailure);
  const example = `?${useSearch()}` === EXAMPLE ? (state?.preview ?? null) : null;
  const products = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/catalog/products`;

  // ق-500: seen is said by the example on the screen, never by the press that asked for it.
  const opened = example !== null;
  useEffect(() => {
    if (opened) void markSeen();
  }, [opened, markSeen]);

  const publish = ({ id }: Draft) =>
    act(async () => {
      setFailure("");
      await dashboardApi(`${products}/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: true }),
      });
      notifyDone(t("productForm.published"));
      await read();
    });

  function go(step: Step) {
    if (step.key === "order_preview") return navigate(home + EXAMPLE);
    if (step.key === "store_shared") return void shareStoreLink(storeSlug, storeName);
    if (step.href) navigate(step.href);
  }
  /** Back home, and on to the step the example ends with; a draft is published from the card. */
  function leaveExample(next?: Step) {
    navigate(home);
    if (next && !(next.key === "first_product" && state?.draft)) go(next);
  }
  const pictureUrl = (of: ExampleOrder) =>
    of.pictureId ? `${products}/${of.productId}/images/${of.pictureId}?v=thumb` : null;
  return { state, example, failure, busy, go, publish, dismiss, leaveExample, pictureUrl };
}
export type Start = ReturnType<typeof useStart>;
