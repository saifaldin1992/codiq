/** The top of an order's page: its number, where it stands, what it comes to, and first moves. */
import type { ReactNode } from "react";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { t } from "@/i18n";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ReliabilityCard } from "@/components/reliability/ReliabilityCard";
import { DeliveryRecordChip } from "./delivery-record";
import { PickupBadge } from "./pickup-badge";
import { NumberHint } from "./number-mark";
import { QuickActions } from "./quick-actions";
import { formatAmount, formatDate, prescriptionBadges, StatusBadge } from "./shared";
import type { Order, Scope } from "./shared";

export function BackToOrders({ onBack }: { onBack: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onBack}
      className="-mr-2 mb-2 text-codiq-text-secondary"
    >
      <ArrowRight className="ml-1 h-4 w-4" />
      {t("orderPage.back")}
    </Button>
  );
}

type Props = { order: Order; scope: Scope; onBack: () => void; children: ReactNode };

/** `children`: the card that moves the order, for whoever may move it. */
export function OrderHead({ order, scope, onBack, children }: Props) {
  const rx = order.prescriptionStatus && prescriptionBadges[order.prescriptionStatus];
  return (
    <Card look="xl">
      <BackToOrders onBack={onBack} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* The words wrap beside the total: the moves below stay in sight. */}
        <div className="min-w-0 flex-1 basis-40">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold text-codiq-text">{order.orderNumber}</h2>
            <StatusBadge status={order.status} fulfilment={order.fulfilment} />
            <PickupBadge order={order} />
            <DeliveryRecordChip record={order.deliveryRecord} />
            {rx ? (
              <Badge data-testid="order-prescription-badge" className={rx.className}>
                {rx.label}
              </Badge>
            ) : null}
          </div>
          <p className="mt-1.5 text-sm text-codiq-text-muted">
            {t("orderPage.placedAt", { at: formatDate(order.createdAt) })}
          </p>
          <NumberHint mark={order.numberMark} />
        </div>
        <div className="shrink-0 rounded-2xl bg-codiq-canvas px-4 py-2.5 text-left">
          <p className="text-[11px] font-bold text-codiq-text-muted">{t("orderPage.total")}</p>
          <p className="mt-0.5 font-bold text-codiq-text">{formatAmount(order.totalIqd)}</p>
        </div>
      </div>
      {scope.kind === "merchant" ? (
        <QuickActions order={order} storeSlug={scope.storeSlug} />
      ) : (
        <ReadOnly />
      )}
      {order.reliability ? ( // ق-365: across the platform, for the top plan
        <div className="mt-5">
          <ReliabilityCard record={order.reliability} />
        </div>
      ) : null}
      {children}
    </Card>
  );
}

function ReadOnly() {
  return (
    <div className="mt-5 rounded-[20px] border border-codiq-border-strong bg-codiq-canvas p-4 text-sm leading-7 text-codiq-text-secondary">
      <div className="flex items-center gap-2 font-bold">
        <ShieldAlert className="h-4 w-4" />
        {t("orderPage.readOnly")}
      </div>
      <p className="mt-1">{t("orderPage.readOnly.body")}</p>
    </div>
  );
}
