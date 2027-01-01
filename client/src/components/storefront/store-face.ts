/**
 * The shop's face — `public-config` and the category tree, fetched once per store and handed out
 * by StorefrontProvider (ق-199) — and the consent its ad pixels wait for.
 *
 * Phase 20B-3 (D-26): the ad pixels are injected HERE and nowhere else — dashboards never mount
 * StorefrontProvider, so this is the structural guarantee that no dashboard page ever loads a
 * marketing script. Events fired before the config resolves are queued inside the pixels module.
 * ح-5: none of them loads before the shopper says yes; until then events wait in that same queue.
 *
 * ق-380: a config that does not arrive is said, not waited for. `missing`: the server answered
 * that there is no such store; `failed`: anything else, and `retryFace` asks again.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  StorefrontApiError,
  type StorefrontConfig,
  storefrontApi,
} from "@/lib/storefront-api";
import type { StorefrontCategory } from "@shared/storefront/category";
import { readPixelConsent, savePixelConsent, type PixelConsent } from "@/lib/pixel-consent";
import { initStorefrontPixels, leaveStorePixels } from "@/lib/storefront-pixels";

export type FaceProblem = "missing" | "failed" | null;

function useConfig(slug: string, attempt: number) {
  const [config, setConfig] = useState<StorefrontConfig | null>(null);
  const [faceProblem, setFaceProblem] = useState<FaceProblem>(null);
  const [askConsent, setAskConsent] = useState<StorefrontConfig["pixels"] | null>(null);
  useEffect(() => {
    let cancelled = false;
    setFaceProblem(null);
    storefrontApi
      .publicConfig(slug)
      .then((loaded) => {
        if (cancelled) return;
        setConfig(loaded);
        const orders = loaded.pixels?.ordersToMeta === true;
        const consent = loaded.pixels ? readPixelConsent(slug, orders) : "denied";
        if (consent === null) setAskConsent(loaded.pixels);
        else initStorefrontPixels(consent === "granted" ? (loaded.pixels ?? {}) : {});
      })
      .catch((error) => {
        if (cancelled) return;
        initStorefrontPixels({});
        const gone = error instanceof StorefrontApiError && error.status === 404;
        setFaceProblem(gone ? "missing" : "failed");
      });
    return () => {
      cancelled = true;
      setAskConsent(null);
      leaveStorePixels(slug);
    };
  }, [slug, attempt]);
  const answerConsent = useCallback(
    (answer: PixelConsent) => {
      savePixelConsent(slug, answer, askConsent?.ordersToMeta === true);
      initStorefrontPixels(answer === "granted" ? (askConsent ?? {}) : {});
      setAskConsent(null);
    },
    [slug, askConsent]
  );
  const consentPending = askConsent !== null;
  return useMemo(
    () => ({ config, faceProblem, consentPending, answerConsent }),
    [config, faceProblem, consentPending, answerConsent]
  );
}

/** `categoriesUnread`: they were asked for and did not come, which is not «the store has none». */
function useCategories(slug: string, attempt: number) {
  const [categories, setCategories] = useState<StorefrontCategory[]>([]);
  const [categoriesUnread, setUnread] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setUnread(false);
    storefrontApi
      .categories(slug)
      .then((data) => {
        if (!cancelled) setCategories(data.categories);
      })
      .catch(() => {
        if (cancelled) return;
        setCategories([]);
        setUnread(true);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, attempt]);
  return useMemo(() => ({ categories, categoriesUnread }), [categories, categoriesUnread]);
}

export function useStoreFace(slug: string) {
  const [attempt, setAttempt] = useState(0);
  const retryFace = useCallback(() => setAttempt((count) => count + 1), []);
  const config = useConfig(slug, attempt);
  const categories = useCategories(slug, attempt);
  return useMemo(() => ({ ...config, ...categories, retryFace }), [config, categories, retryFace]);
}
