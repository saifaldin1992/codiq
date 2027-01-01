/**
 * ق-204 — the merchant's home, in the reference dashboard's arrangement and
 * the platform's own colours: a new store's first steps until they are done (ق-500),
 * the verification banner, a dismissible promo,
 * the store's identity strip with its balance and share button, four headline
 * numbers compared with yesterday, «ماذا يحدث اليوم؟», the key indicators over
 * a date range, the latest orders, and a side column with the couriers' cash, the
 * store's address and the settings. One request feeds all of it (ق-202). On a phone
 * the identity strip comes first: the balance is seen before any scrolling (ق-451).
 */
import { Suspense } from "react";
import { VerifyBanner } from "@/components/home/VerifyBanner";
import { Button } from "@/components/ui/button";
import { LoadingLine } from "@/components/ui/loading-line";
import { lazyScreen } from "@/lib/lazy-page";
import { HomeAside } from "./home/HomeAside";
import { HomeIdentity } from "./home/HomeIdentity";
import { HomeIndicators } from "./home/HomeIndicators";
import { HomeKpis } from "./home/HomeKpis";
import { HomeOrders } from "./home/HomeOrders";
import { HomePromo } from "./home/HomePromo";
import { HomeToday } from "./home/HomeToday";
import { homeView, type HomeView, useMerchantHome } from "./home/merchant-home";
import { useStart } from "./onboarding/use-start";

/** They arrive for a store that is still starting; one that finished never asks for them. */
const StartCard = lazyScreen(() => import("./onboarding/StartCard"), "StartCard");
const PushReminder = lazyScreen(() => import("./push/MerchantPushCard"), "MerchantPushCard");
const ExampleOrder = lazyScreen(() => import("./onboarding/ExampleOrder"), "ExampleOrder");

export function MerchantHome({
  storeSlug,
  navigate,
}: {
  storeSlug?: string;
  navigate: (path: string) => void;
}) {
  const page = useMerchantHome(storeSlug, navigate);
  const { home, error, load } = page;
  if (!storeSlug)
    return (
      <div className="max-w-[640px] rounded-2xl border border-codiq-border bg-codiq-canvas px-4 py-3 text-sm leading-6 text-codiq-text-secondary">
        اختر متجراً عبر مبدّل المتاجر لعرض رئيسيته.
      </div>
    );
  if (error && !home)
    return (
      <div
        role="alert"
        className="rounded-2xl border border-codiq-danger-border bg-codiq-danger-soft p-4 text-sm text-codiq-danger"
      >
        {error}{" "}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mr-2"
          onClick={() => void load()}
        >
          إعادة المحاولة
        </Button>
      </div>
    );
  if (!home) return <LoadingLine>جارٍ تحميل رئيسية المتجر…</LoadingLine>;
  return <HomeScreen view={homeView({ ...page, storeSlug }, home)} />;
}

function HomeScreen({ view }: { view: HomeView }) {
  const { navigate, dashboard, store, storeSlug } = view;
  const start = useStart({ storeSlug, storeName: store.name, home: dashboard(""), navigate });
  if (start.example)
    return (
      <Suspense fallback={<LoadingLine />}>
        <ExampleOrder of={start.example} start={start} />
      </Suspense>
    );

  return (
    <div className="flex flex-col gap-5" data-testid="merchant-home">
      {start.state?.visible ? (
        <Suspense>
          <StartCard
            start={start}
            storeName={store.name}
            selling={view.home.recentOrders.length > 0}
          />
        </Suspense>
      ) : null}
      {!store.verifiedAt ? (
        <VerifyBanner onComplete={() => navigate(dashboard("/settings/storefront"))} />
      ) : null}
      <Suspense>
        <PushReminder reminder />
      </Suspense>
      <HomePromo view={view} />

      <div className="max-sm:order-first">
        <HomeIdentity view={view} />
      </div>

      <HomeKpis view={view} />

      <HomeToday view={view} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          <HomeIndicators view={view} />

          <HomeOrders view={view} />
        </div>

        <HomeAside view={view} />
      </div>
    </div>
  );
}
