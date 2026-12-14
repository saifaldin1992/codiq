import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  Cart,
  Customer,
  errorMessage,
  StorefrontCategory,
  StorefrontApiError,
  StorefrontConfig,
  storefrontApi,
} from "@/lib/storefront-api";
import { initStorefrontPixels, trackPageView } from "@/lib/storefront-pixels";
import { readPixelConsent, savePixelConsent, type PixelConsent } from "@/lib/pixel-consent";

type StorefrontContextValue = {
  slug: string;
  cart: Cart | null;
  customer: Customer | null;
  loading: boolean;
  notice: string | null;
  /**
   * ق-199: the shop's face — name, logo, announcement, contact, policies, payment methods, home
   * sections. `null` until it arrives.
   */
  config: StorefrontConfig | null;
  /**
   * The nested category tree, shared by the header drawer, the catalog filter and the breadcrumb.
   */
  categories: StorefrontCategory[];
  refreshCart: () => Promise<Cart>;
  refreshAccount: () => Promise<Customer | null>;
  refreshAll: () => Promise<void>;
  setNotice: (notice: string | null) => void;
  setCart: (cart: Cart) => void;
  setCustomer: (customer: Customer | null) => void;
  /** ح-5: the consent bar is waiting for an answer (the footer shows it, inside the shell). */
  consentPending: boolean;
  answerConsent: (answer: PixelConsent) => void;
};
const StorefrontContext = createContext<StorefrontContextValue | null>(null);

/** The product id when the route is a product page — the beacon counts a view then. */
function productIdOf(location: string): string | undefined {
  const match = location.match(/\/products\/([^/?#]+)$/);
  return match?.[1];
}

export function StorefrontProvider({
  slug,
  children,
}: {
  slug: string;
  children: React.ReactNode;
}) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [config, setConfig] = useState<StorefrontConfig | null>(null);
  const [categories, setCategories] = useState<StorefrontCategory[]>([]);
  // ح-5: the store's pixels, held back until the shopper answers the consent bar.
  const [askConsent, setAskConsent] = useState<StorefrontConfig["pixels"] | null>(null);
  const [location] = useLocation();
  const refreshCart = useCallback(async () => {
    const data = await storefrontApi.cart(slug);
    setCart(data.cart);
    return data.cart;
  }, [slug]);
  const refreshAccount = useCallback(
    async (attempt = 0): Promise<Customer | null> => {
      try {
        const data = await storefrontApi.account(slug);
        setCustomer(data.customer);
        return data.customer;
      } catch (error) {
        // The server refusing the session signs him out. A dropped connection or a 5xx is tried
        // again: sign-in answers only a token, so this read is what tells the page who he is.
        if (error instanceof StorefrontApiError && error.status < 500) {
          setCustomer(null);
          return null;
        }
        if (attempt >= 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
        return refreshAccount(attempt + 1);
      }
    },
    [slug]
  );
  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([refreshCart(), refreshAccount()]);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [refreshCart, refreshAccount]);
  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);
  // ق-199: ONE fetch of the shop's face per mount, exposed through the context —
  // the shell and the home page used to fetch it separately.
  //
  // Phase 20B-3 (D-26): the ad pixels are injected HERE and nowhere else —
  // dashboards never mount StorefrontProvider, so this is the structural
  // guarantee that no dashboard page ever loads a marketing script. Events
  // fired before the config resolves are queued inside the pixels module. ح-5: and none of them
  // loads before the shopper says yes; until they answer, events wait in that same queue.
  useEffect(() => {
    let cancelled = false;
    storefrontApi
      .publicConfig(slug)
      .then((loaded) => {
        if (cancelled) return;
        setConfig(loaded);
        const consent = loaded.pixels ? readPixelConsent(slug) : "denied";
        if (consent === null) setAskConsent(loaded.pixels);
        else initStorefrontPixels(consent === "granted" ? (loaded.pixels ?? {}) : {});
      })
      .catch(() => {
        if (!cancelled) initStorefrontPixels({});
      });
    storefrontApi
      .categories(slug)
      .then((data) => {
        if (!cancelled) setCategories(data.categories);
      })
      .catch(() => {
        if (!cancelled) setCategories([]);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);
  // PageView on every storefront route change (the mount itself included) —
  // and, ق-202, the store's own visit beacon, with the product when it is one.
  useEffect(() => {
    trackPageView();
    void storefrontApi.visit(slug, productIdOf(location));
  }, [slug, location]);
  const answerConsent = useCallback(
    (answer: PixelConsent) => {
      savePixelConsent(slug, answer);
      initStorefrontPixels(answer === "granted" ? (askConsent ?? {}) : {});
      setAskConsent(null);
    },
    [slug, askConsent]
  );
  const value = useMemo(
    () => ({
      slug,
      cart,
      customer,
      loading,
      notice,
      config,
      categories,
      refreshCart,
      refreshAccount,
      refreshAll,
      setNotice,
      setCart,
      setCustomer,
      consentPending: askConsent !== null,
      answerConsent,
    }),
    [
      askConsent,
      answerConsent,
      slug,
      cart,
      customer,
      loading,
      notice,
      config,
      categories,
      refreshCart,
      refreshAccount,
      refreshAll,
    ]
  );
  return <StorefrontContext.Provider value={value}>{children}</StorefrontContext.Provider>;
}
export function useStorefront() {
  const context = useContext(StorefrontContext);
  if (!context) throw new Error("StorefrontProvider is required.");
  return context;
}
