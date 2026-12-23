import {
  ArrowLeft,
  Banknote,
  Copy,
  LayoutTemplate,
  type LucideIcon,
  MapPin,
  Settings2,
  Truck,
} from "lucide-react";
import { CodOutstandingCard } from "@/components/CodOutstandingCard";
import { HomeBalanceCard } from "@/components/home/HomeBalance";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { HomeView } from "./merchant-home";

/** The side column: the balance, the store's address, and the settings. */
export function HomeAside({ view }: { view: HomeView }) {
  const { home, navigate, dashboard, storeSlug } = view;
  return (
    <aside className="space-y-4">
      {home.wallet ? (
        <HomeBalanceCard
          wallet={home.wallet}
          onOpen={() => navigate(dashboard("/orders/settlements"))}
        />
      ) : null}
      <CodOutstandingCard storeSlug={storeSlug} href={dashboard("/orders/delivery")} />
      <HomeAddress view={view} />
      <HomeSettings view={view} />
    </aside>
  );
}

function HomeAddress({ view: { store, navigate, dashboard } }: { view: HomeView }) {
  return (
    <Card as="section" data-testid="home-address">
      <p className="flex items-center gap-2 text-xs font-bold text-codiq-text-secondary">
        <MapPin className="h-4 w-4 text-codiq-accent" />
        عنوان المتجر
      </p>
      {store.addressLine || store.city ? (
        <p className="mt-2 text-sm leading-6 text-codiq-text">
          {[store.addressLine, store.city].filter(Boolean).join("، ")}
        </p>
      ) : (
        <p className="mt-2 text-xs leading-6 text-codiq-text-muted">
          لم تكتب عنوان متجرك بعد — يظهر لزبائنك في تذييل المتجر.
        </p>
      )}
      {store.supportPhone ? (
        <p className="mt-1 text-xs text-codiq-text-muted" dir="ltr">
          {store.supportPhone}
        </p>
      ) : null}
      <Button
        variant="text"
        type="button"
        onClick={() => navigate(dashboard("/settings/storefront"))}
        className="mt-3"
      >
        {store.addressLine ? "تعديل" : "أضف العنوان"}
      </Button>
    </Card>
  );
}

function HomeSettings({ view: { navigate, dashboard } }: { view: HomeView }) {
  return (
    <Card as="section" data-testid="home-settings">
      <p className="flex items-center gap-2 text-xs font-bold text-codiq-text-secondary">
        <Settings2 className="h-4 w-4 text-codiq-accent" />
        الإعدادات
      </p>
      <ul className="mt-3 space-y-1 text-sm">
        {[
          ["/settings/storefront", "واجهة المتجر", LayoutTemplate],
          ["/settings/payments", "وسائل الدفع", Banknote],
          ["/settings/shipping", "التوصيل", Truck],
          ["/settings/integrations", "التكاملات والبكسلات", Copy],
        ].map(([path, label, Icon]) => (
          <li key={path as string}>
            <button
              type="button"
              onClick={() => navigate(dashboard(path as string))}
              className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-right font-semibold text-codiq-text hover:bg-codiq-canvas"
            >
              <span className="flex items-center gap-2">
                {(() => {
                  const I = Icon as LucideIcon;
                  return <I className="h-4 w-4 text-codiq-text-muted" />;
                })()}
                {label as string}
              </span>
              <ArrowLeft className="h-3.5 w-3.5 text-codiq-text-muted" />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
