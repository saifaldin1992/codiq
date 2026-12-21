/**
 * The shopper's orders — list. Split verbatim from MarketOrdersPages.tsx (review batch 2, ت-١١);
 * MarketOrdersPages.tsx re-exports what it always exported.
 */
import { useState, useMemo } from "react";
import { LoaderCircle, Package, Store } from "lucide-react";
import { Link } from "wouter";
import { useShopper } from "../../market-shopper";
import { useMarketList } from "../../use-market-list";
import { MarketSignIn } from "../MarketAccountPages";
import { MarketEmptyState } from "../../MarketEmptyState";
import { iqd } from "../../market-products";
import { MoreButton } from "../../components/MoreButton";
import { LOCALE } from "@/lib/locale";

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
          <button
            key={entry.value}
            type="button"
            aria-pressed={tab === entry.value}
            onClick={() => setTab(entry.value)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold ${tab === entry.value ? "bg-codiq-accent text-codiq-surface" : "bg-codiq-surface text-codiq-text-secondary"}`}
          >
            {entry.label}
          </button>
        ))}
      </div>
      {!list.items ? (
        <p className="text-center text-sm text-codiq-text-muted">
          <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> جارٍ التحميل…
        </p>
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
            <Link
              href={`/orders/${order.id}`}
              className="block space-y-2 rounded-[22px] bg-codiq-surface p-4 shadow-sm"
              data-testid={`market-order-${order.id}`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-sm font-black text-codiq-text">
                  <Store className="h-4 w-4 text-codiq-accent" /> {order.store.name}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${TONE[order.status] ?? "bg-codiq-accent-soft text-codiq-accent-on-soft"}`}
                >
                  {order.statusLabel}
                </span>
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
            </Link>
          </li>
        ))}
      </ul>
      <MoreButton list={list} />
    </div>
  );
}
