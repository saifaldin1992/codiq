/**
 * The shopper's orders — list. Split verbatim from MarketOrdersPages.tsx (review batch 2, ت-١١);
 * MarketOrdersPages.tsx re-exports what it always exported.
 */
import { useState, useMemo } from "react";
import { Package, Store } from "lucide-react";
import { Link } from "wouter";
import { useShopper } from "../../market-shopper";
import { useMarketList } from "../../use-market-list";
import { MarketSignIn } from "../MarketAccountPages";
import { MarketEmptyState } from "../../MarketEmptyState";
import { iqd } from "../../market-products";
import { MoreButton } from "../../components/MoreButton";
import { LOCALE } from "@/lib/locale";
import { LoadingLine } from "@/components/ui/loading-line";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";

type OrderCard = {
  id: string;
  orderNumber: string;
  status: string;
  statusLabel: string;
  fulfilment: string;
  totalIqd: number;
  createdAt: string;
  store: { slug: string; name: string };
  itemCount: number;
  preview: string[];
};

const TABS = [
  { value: "", label: "الكل" },
  { value: "active", label: "الجارية" },
  { value: "done", label: "المنتهية" },
];

const TONE: Record<string, string> = {
  completed: "bg-codiq-success-soft text-codiq-success",
  cancelled: "bg-codiq-danger-soft text-codiq-danger",
  rejected: "bg-codiq-danger-soft text-codiq-danger",
  returned: "bg-codiq-neutral-soft text-codiq-text-secondary",
};

export function MarketOrdersPage() {
  const { status, shopper } = useShopper();
  const [tab, setTab] = useState("");
  const url = useMemo(
    () => (shopper ? `/api/market/orders?limit=20${tab ? `&status=${tab}` : ""}` : null),
    [shopper, tab]
  );
  const list = useMarketList<OrderCard>(url, "orders");
  if (status === "loading") return null;
  if (!shopper) return <MarketSignIn />;
  return (
    <div className="space-y-4" data-testid="market-orders">
      <h1 className="text-xl font-black text-codiq-text">طلباتي</h1>
      <div className="flex gap-2">
        {TABS.map((entry) => (
          <Chip on={tab === entry.value} key={entry.value} onClick={() => setTab(entry.value)}>
            {entry.label}
          </Chip>
        ))}
      </div>
      {!list.items ? (
        <LoadingLine className="text-center" />
      ) : null}
      {list.items?.length === 0 ? (
        <MarketEmptyState
          icon={Package}
          title="لا توجد طلبات هنا"
          body="جرّب تبويباً آخر أو ابدأ التسوّق من الرئيسيّة."
        />
      ) : null}
      <ul className="space-y-3">
        {list.items?.map((order) => (
          <li key={order.id}>
            <Card
              as={Link}
              look="md"
              href={`/orders/${order.id}`}
              className="block space-y-2"
              data-testid={`market-order-${order.id}`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-sm font-black text-codiq-text">
                  <Store className="h-4 w-4 text-codiq-accent" /> {order.store.name}
                </span>
                <Badge tone="accent" size="sm" className={TONE[order.status]}>
                  {order.statusLabel}
                </Badge>
              </div>
              <p className="truncate text-xs text-codiq-text-secondary">
                {order.preview.join("، ")}
                {order.itemCount > order.preview.length
                  ? ` و${(order.itemCount - order.preview.length).toLocaleString(LOCALE)} منتج آخر`
                  : ""}
              </p>
              <div className="flex justify-between text-xs text-codiq-text-muted">
                <span>
                  طلب #{order.orderNumber} — {new Date(order.createdAt).toLocaleDateString(LOCALE)}
                </span>
                <span className="font-bold text-codiq-text">{iqd(order.totalIqd)}</span>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <MoreButton list={list} />
    </div>
  );
}
