import { Boxes, CalendarDays, MapPin, ShoppingBag, Users, Wallet } from "lucide-react";
import { MerchantOnboarding } from "@/components/MerchantOnboarding";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { numberFormat as number } from "@/lib/locale";
import type { HomeView } from "./merchant-home";

/** «ماذا يحدث اليوم؟» */
export function HomeToday({ view }: { view: HomeView }) {
  const { todayLabel, store, navigate, home, storeSlug } = view;
  return (
    <Card as="section" data-testid="home-today">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-black text-codiq-text">ماذا يحدث اليوم؟</h2>
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-codiq-text-muted">
          <CalendarDays className="h-4 w-4" />
          {todayLabel}
          {store.city ? (
            <>
              <span>·</span>
              <MapPin className="h-3.5 w-3.5" />
              {store.city}
            </>
          ) : null}
        </p>
      </div>
      <TodayTasks view={view} />
      <div className="mt-4">
        <MerchantOnboarding
          storeSlug={storeSlug}
          storeName={home?.store.name}
          navigate={navigate}
        />
      </div>
    </Card>
  );
}

function TodayTasks({
  view: { navigate, dashboard, newToday, awaitingTransfer, home, store },
}: {
  view: HomeView;
}) {
  return (
    <ul className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
      <li>
        <Button
          variant="secondary"
          size="sm"
          type="button"
          onClick={() => navigate(dashboard("/orders/action-needed"))}
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          {number.format(newToday)} طلب جديد اليوم
        </Button>
      </li>
      {awaitingTransfer ? (
        <li>
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => navigate(dashboard("/orders"))}
            className="text-codiq-warning"
          >
            <Wallet className="h-3.5 w-3.5" />
            {number.format(awaitingTransfer)} طلب بانتظار التحويل
          </Button>
        </li>
      ) : null}
      <li>
        <Button
          variant="destructive-soft"
          size="sm"
          type="button"
          onClick={() => navigate(dashboard("/products/inventory"))}
          className={home.lowStock.count ? "" : "bg-codiq-success-soft text-codiq-success"}
        >
          <Boxes className="h-3.5 w-3.5" />
          {home.lowStock.count
            ? `${number.format(home.lowStock.count)} منتج مخزونه منخفض`
            : "المخزون بخير"}
        </Button>
      </li>
      <li>
        <Badge tone="neutral" size="lg">
          <Users className="h-3.5 w-3.5" />
          {store.guestCheckoutEnabled ? "الشراء كضيف مفعّل" : "الشراء يتطلب حساباً"}
        </Badge>
      </li>
    </ul>
  );
}
