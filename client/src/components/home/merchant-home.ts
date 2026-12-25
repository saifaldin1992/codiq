/** ق-202, ق-204 — the merchant's home: one request, and what the screen makes of it. */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AccountNow } from "@/components/home/HomeBalance";
import { baghdadToday, dayRange } from "@/lib/baghdad-time";
import { dashboardApi } from "@/lib/dashboard-api";
import { LOCALE } from "@/lib/locale";
import { shareStoreLink } from "@/lib/store-share";

type DaySummary = {
  day: string;
  salesIqd: number;
  ordersCount: number;
  visits: number;
  visitors: number;
  conversionPct: number | null;
};

type Home = {
  store: {
    name: string;
    slug: string;
    defaultSubdomain: string;
    customDomain: string | null;
    verifiedAt: string | null;
    addressLine: string | null;
    city: string | null;
    supportPhone: string | null;
    guestCheckoutEnabled: boolean;
    hasLogo: boolean;
  };
  today: DaySummary;
  yesterday: DaySummary;
  /** Counted by the server: `recentOrders` is only the latest few. */
  waiting: { newToday: number; awaitingTransfer: number };
  range: { from: string; to: string };
  byStatus: { status: string; count: number; totalIqd: number }[];
  byPaymentMethod: { code: string; count: number; totalIqd: number }[];
  byHour: { hour: number; count: number }[];
  topProducts: { productId: string; name: string; units: number; revenueIqd: number }[];
  mostViewed: { productId: string; name: string; views: number }[];
  lowStock: {
    count: number;
    products: { id: string; name: string; stockQuantity: number; lowStockThreshold: number }[];
  };
  /** null for staff: the wallet is the merchant's, across all his stores (audit 14-أ). */
  wallet: AccountNow | null;
  recentOrders: {
    id: string;
    orderNumber: string;
    status: string;
    totalIqd: number;
    customerName: string;
    createdAt: string;
    paymentMethodCode: string;
    paymentStatus: string;
  }[];
};

const PROMO_KEY = "codiq:merchant-home:promo:v1";

/** The days chosen, for the server; null while one of the two is not. */
export function rangeQuery(from: string, to: string) {
  const range = dayRange(from, to);
  return range && new URLSearchParams(range).toString();
}

/** The announcement, until this merchant closes it on this device. */
function usePromo() {
  const [promo, setPromo] = useState(() => {
    try {
      return localStorage.getItem(PROMO_KEY) !== "dismissed";
    } catch {
      return true;
    }
  });
  function dismissPromo() {
    setPromo(false);
    try {
      localStorage.setItem(PROMO_KEY, "dismissed");
    } catch {
      /* private mode */
    }
  }
  return { promo, dismissPromo };
}

/** What the home screen reads, over the days asked for, and the acts on it. */
export function useMerchantHome(storeSlug: string | undefined, navigate: (path: string) => void) {
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [from, setFrom] = useState(() => baghdadToday(-6));
  const [to, setTo] = useState(() => baghdadToday());
  const news = usePromo();
  const dashboard = (path: string) =>
    storeSlug
      ? `/merchant/stores/${encodeURIComponent(storeSlug)}/dashboard${path}`
      : `/merchant/dashboard${path}`;

  const load = useCallback(async () => {
    const query = rangeQuery(from, to);
    if (!storeSlug || !query) return;
    setLoading(true);
    try {
      const body = await dashboardApi<{ home: Home }>(
        `/api/merchant/stores/${encodeURIComponent(storeSlug)}/dashboard/home?${query}`
      );
      setHome(body.home);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تحميل الرئيسية.");
    } finally {
      setLoading(false);
    }
  }, [storeSlug, from, to]);
  useEffect(() => {
    void load();
  }, [load]);

  const storeUrl = useMemo(
    () =>
      storeSlug && typeof window !== "undefined"
        ? `${window.location.origin}/store/${storeSlug}`
        : "",
    [storeSlug]
  );
  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(LOCALE, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Baghdad",
      }).format(new Date()),
    []
  );
  async function share() {
    if (storeSlug) await shareStoreLink(storeSlug, home?.store.name ?? storeSlug);
  }
  const chosen = { home, error, loading, load, from, setFrom, to, setTo };
  return { ...chosen, ...news, navigate, dashboard, storeUrl, todayLabel, share };
}

/** The home once it has arrived: the same, and what the screen counts from it. */
export function homeView(
  page: ReturnType<typeof useMerchantHome> & { storeSlug: string },
  home: Home
) {
  const { store, today, yesterday, waiting } = home;
  const hourMax = Math.max(1, ...home.byHour.map((row) => row.count));
  return { ...page, home, store, today, yesterday, ...waiting, hourMax };
}

export type HomeView = ReturnType<typeof homeView>;
