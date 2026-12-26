import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "wouter";
import {
  Cart,
  Customer,
  errorMessage,
  StorefrontApiError,
  StorefrontConfig,
  storefrontApi,
} from "@/lib/storefront-api";
import type { StorefrontCategory } from "@shared/storefront/category";
import { arStorefrontPieces as words } from "@/i18n/ar-storefront-pieces";
import { trackPageView } from "@/lib/storefront-pixels";
import { type PageName, useStoreTitle } from "@/lib/store-title";
import type { PixelConsent } from "@/lib/pixel-consent";
import { useStoreFace, type FaceProblem } from "@/components/storefront/store-face";

type StorefrontContextValue = {
  slug: string;
  cart: Cart | null;
  customer: Customer | null;
  /** ق-483: who he is was not answered, which is not «nobody is signed in». */
  accountUnread: boolean;
  loading: boolean;
  notice: string | null;
  /**
   * ق-199: the shop's face — name, logo, announcement, contact, policies, payment methods, home
   * sections. `null` until it arrives.
   */
  config: StorefrontConfig | null;
  /** ق-380: why `config` did not arrive, and another try. */
  faceProblem: FaceProblem;
  retryFace: () => void;
  /**
   * The nested category tree, shared by the header drawer, the catalog filter and the breadcrumb.
   */
  categories: StorefrontCategory[];
  categoriesUnread: boolean;
  refreshCart: () => Promise<Cart>;
  refreshAccount: () => Promise<Customer | null>;
  refreshAll: () => Promise<void>;
  setNotice: (notice: string | null) => void;
  setCart: (cart: Cart) => void;
  setCustomer: (customer: Customer | null) => void;
  /** ح-5: the consent bar is waiting for an answer (the footer shows it, inside the shell). */
  consentPending: boolean;
  /** ق-483: an open page's own name for the browser tab (`usePageName`). */
  setPageName: (name: PageName) => void;
  answerConsent: (answer: PixelConsent) => void;
};
const StorefrontContext = createContext<StorefrontContextValue | null>(null);

/** The product id when the route is a product page — the beacon counts a view then. */
function productIdOf(location: string): string | undefined {
  const match = location.match(/\/products\/([^/?#]+)$/);
  return match?.[1];
}

/** An answer about him: not a dropped connection (0), a full minute (429) or a failing server. */
const refusesSession = (error: unknown) =>
  error instanceof StorefrontApiError &&
  error.status >= 400 &&
  error.status < 500 &&
  error.status !== 429;

export function StorefrontProvider({
  slug,
  children,
}: {
  slug: string;
  children: React.ReactNode;
}) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [accountUnread, setAccountUnread] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const face = useStoreFace(slug);
  const [location] = useLocation();
  const [pageName, setPageName] = useState<PageName>(null);
  useStoreTitle(location, face.config?.name, pageName);
  const refreshCart = useCallback(async () => {
    const data = await storefrontApi.cart(slug);
    setCart(data.cart);
    return data.cart;
  }, [slug]);
  const left = useRef(false); // the store was left: nobody waits for another try
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);
  const refreshAccount = useCallback(
    async (attempt = 0): Promise<Customer | null> => {
      try {
        const data = await storefrontApi.account(slug);
        setCustomer(data.customer);
        setAccountUnread(false);
        return data.customer;
      } catch (error) {
        // The server refusing the session signs him out; anything else is tried again: sign-in
        // answers only a token, so this read is what tells the page who he is.
        if (refusesSession(error)) {
          setCustomer(null);
          setAccountUnread(false);
          return null;
        }
        if (attempt >= 2) {
          setAccountUnread(true);
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
        if (left.current) throw error;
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
  // PageView on every storefront route change (the mount itself included) —
  // and, ق-202, the store's own visit beacon, with the product when it is one.
  useEffect(() => {
    trackPageView();
    void storefrontApi.visit(slug, productIdOf(location));
  }, [slug, location]);
  const value = useMemo(
    () => ({
      slug,
      cart,
      customer,
      accountUnread,
      loading,
      notice,
      ...face,
      refreshCart,
      refreshAccount,
      refreshAll,
      setNotice,
      setCart,
      setCustomer,
      setPageName,
    }),
    [
      slug,
      cart,
      customer,
      accountUnread,
      loading,
      notice,
      face,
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

/** «خروج»: the session ends, and its cart leaves the page with it (ق-519). */
const NO_CART: Cart = {
  ...{ id: null, status: "empty", version: 0, expiresAt: null },
  ...{ ownerKind: "guest", items: [] },
};

export function useLeaveStore() {
  const { slug, setCustomer, setCart, setNotice } = useStorefront();
  const [, navigate] = useLocation();
  return async () => {
    try {
      await storefrontApi.logout(slug);
      setCustomer(null);
      setCart(NO_CART);
      setNotice(words.left);
      navigate(`/store/${slug}`);
    } catch (error) {
      setNotice(errorMessage(error));
    }
  };
}
