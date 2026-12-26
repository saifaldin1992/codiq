/**
 * One order in the orders list — moved out of list.tsx for ل-10, where the merchant chooses
 * which of its optional parts show (the order number, status and checkbox always do).
 */
import { CalendarDays, Store, UserRound } from "lucide-react";
import type { ListPrefs } from "@/lib/list-prefs";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { StageBadge } from "./board-filters";
import { ContactBadge } from "./contact";
import { PickupBadge } from "./pickup-badge";
import { NumberBadge } from "./number-mark";
import { DeliveryRecordChip } from "./delivery-record";
import {
  type Order,
  type Scope,
  StatusBadge,
  detailPath,
  formatAmount,
  formatDate,
} from "./shared";
import type { Board } from "./status-counts";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const ORDER_COLUMNS = ["customer", "tags", "stage", "delivery", "total", "date"] as const;
export type OrderColumn = (typeof ORDER_COLUMNS)[number];

export function OrderRow({
  order,
  scope,
  board,
  view,
  justArrived,
  selected,
  onToggle,
  navigate,
}: RowProps & {
  /** ق-472: it came while the list is open. */
  justArrived: boolean;
  selected: boolean;
  onToggle: () => void;
  navigate: (path: string) => void;
}) {
  return (
    <Card
      as="article"
      look="md"
      data-testid="order-row"
      className={cn(
        "transition hover:border-codiq-border-strong",
        justArrived && "border border-codiq-accent"
      )}
    >
      <div className="flex items-start gap-3">
        {scope.kind === "merchant" ? (
          <input
            type="checkbox"
            data-testid={`order-select-${order.orderNumber}`}
            aria-label={t("list.selectOrder", { number: order.orderNumber })}
            checked={selected}
            onChange={onToggle}
            className="mt-1 h-4 w-4 shrink-0 accent-codiq-accent"
          />
        ) : null}
        <button
          type="button"
          onClick={() => navigate(detailPath(scope, order.id))}
          className="min-w-0 flex-1 text-right"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <OrderSummary {...{ order, scope, board, view, justArrived }} />
            <OrderAmount order={order} view={view} />
          </div>
        </button>
      </div>
    </Card>
  );
}

type RowProps = {
  order: Order;
  scope: Scope;
  board: Board | null;
  view: ListPrefs<OrderColumn>;
};

type SummaryProps = RowProps & { justArrived: boolean };

function OrderSummary({ order, scope, board, view, justArrived }: SummaryProps) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-bold text-codiq-text">{order.orderNumber}</p>
        <StatusBadge status={order.status} fulfilment={order.fulfilment} />
        <PickupBadge order={order} />
        <NumberBadge mark={order.numberMark} />
        <ContactBadge mark={order.contactMark} />
        {justArrived ? <Badge tone="accent">{t("orders.list.arrived.now")}</Badge> : null}
        {order.codesOwed ? <Badge tone="danger">{t("digital.order.codesOwed")}</Badge> : null}
        {view.shows("stage") ? <StageBadge board={board} order={order} /> : null}
        {view.shows("delivery") ? <DeliveryRecordChip record={order.deliveryRecord} /> : null}
      </div>
      {view.shows("customer") ? (
        <p
          data-testid="order-row-customer"
          className="mt-2 flex items-center gap-1.5 text-xs text-codiq-text-muted"
        >
          <UserRound className="h-3.5 w-3.5" />
          {order.customerName}
        </p>
      ) : null}
      {scope.kind === "platform" && order.store ? (
        <p className="mt-1 flex items-center gap-1.5 text-xs text-codiq-text-muted">
          <Store className="h-3.5 w-3.5" />
          {order.store.name} · {order.store.merchant?.businessName ?? ""}
        </p>
      ) : null}
      {view.shows("tags") && order.internalTags?.length ? (
        <span data-testid={`order-tags-${order.orderNumber}`} className="mt-2 flex flex-wrap gap-1">
          {order.internalTags.map((tag) => (
            <Badge key={tag} tone="neutral" size="sm">
              {tag}
            </Badge>
          ))}
        </span>
      ) : null}
    </div>
  );
}

function OrderAmount({ order, view }: Pick<RowProps, "order" | "view">) {
  return (
    <div className="shrink-0 text-left">
      {view.shows("total") ? (
        <p className="font-bold text-codiq-text">{formatAmount(order.totalIqd)}</p>
      ) : null}
      {view.shows("date") ? (
        <p className="mt-1 flex items-center justify-end gap-1 text-[11px] text-codiq-text-muted">
          <CalendarDays className="h-3.5 w-3.5" />
          {formatDate(order.createdAt)}
        </p>
      ) : null}
    </div>
  );
}
