/**
 * The orders workspace — market. Split verbatim from OrderWorkspace.tsx (review batch 7, ت-٢);
 * OrderWorkspace.tsx re-exports what it always exported.
 */
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { type Scope, type OrderStatus, basePath, api, errorMessage, Notice } from "./shared";
import { t } from "@/i18n";
import { usePanelRead } from "@/hooks/usePanelRead";
import { PanelNotRead } from "@/components/ui/not-read";
import { useMay } from "@/lib/may";
import { SelectField, TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";

/**
 * Marketplace M6 — the market side of one order: the finer delivery step the
 * shopper sees, the shopper's receipt code typed in to mark it delivered, and
 * what the shopper said (cancel reason, rating). The code itself never reaches
 * this screen; the store only types what the shopper hands over.
 */
type MarketOrderView = {
  deliveryStage: string | null;
  deliveryStageAt: string | null;
  deliveryStages: { code: string; label: string }[];
  cancelReason: string | null;
  handover: { used: boolean; attemptsLeft: number } | null;
  rating: {
    storeStars: number;
    deliveryStars: number | null;
    tagLabels: string[];
    note: string | null;
  } | null;
};

export function OrderMarketPanel({
  scope,
  orderId,
  orderStatus,
  viaMarket,
  fulfilment,
  onChanged,
}: {
  scope: Extract<Scope, { kind: "merchant" }>;
  orderId: string;
  orderStatus: OrderStatus;
  viaMarket?: boolean;
  fulfilment?: string;
  onChanged: () => void;
}) {
  const base = `${basePath(scope)}/${orderId}`;
  const { view, setView, reload, unread } = usePanelRead<MarketOrderView>(`${base}/market`);
  const [code, setCode] = useState("");
  const mayMove = useMay()("orders.update");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const status = useRef(orderStatus);
  useEffect(() => {
    if (status.current === orderStatus) return;
    status.current = orderStatus;
    void reload(); // what may be done to it follows its status
  }, [reload, orderStatus]);
  const title = t(viaMarket ? "orderPage.source.market" : "orderPage.stage");
  if (!view) return <PanelNotRead of={title} why={unread} onRetry={reload} />;
  const pickup = fulfilment === "pickup";
  const stageOpen =
    mayMove && !pickup && (orderStatus === "preparation" || orderStatus === "out_for_delivery");
  const handoverOpen =
    mayMove &&
    view.handover &&
    !view.handover.used &&
    view.handover.attemptsLeft > 0 &&
    (orderStatus === "out_for_delivery" || (pickup && orderStatus === "preparation"));
  async function setStage(stage: string) {
    setBusy(true);
    setMessage(null);
    try {
      setView(
        await api<MarketOrderView>(`${base}/delivery-stage`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ stage: stage || null }),
        })
      );
    } catch (error) {
      setMessage({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  async function confirm(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api(`${base}/handover`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      setCode("");
      setMessage({ kind: "success", text: "تمّ التسليم واكتمل الطلب." });
      onChanged();
    } catch (error) {
      setMessage({ kind: "error", text: errorMessage(error) });
      await reload();
    } finally {
      setBusy(false);
    }
  }
  if (!stageOpen && !handoverOpen && !message && !view.cancelReason && !view.rating) return null;
  return (
    <Card as="section" look="lg soft" className="space-y-4" data-testid="order-market-panel">
      <h3 className="text-base font-bold text-codiq-text">{title}</h3>
      {stageOpen ? (
        <label className="block space-y-1.5 text-sm">
          <span className="font-semibold text-codiq-text-secondary">
            مرحلة التوصيل التي يراها الزبون
          </span>
          <SelectField
            value={view.deliveryStage ?? ""}
            disabled={busy}
            onChange={(event) => void setStage(event.target.value)}
            data-testid="order-market-stage"
          >
            <option value="">بلا تفصيل</option>
            {view.deliveryStages.map((stage) => (
              <option key={stage.code} value={stage.code}>
                {stage.label}
              </option>
            ))}
          </SelectField>
        </label>
      ) : null}
      {handoverOpen ? (
        <form onSubmit={(event) => void confirm(event)} className="space-y-2">
          <p className="text-sm font-semibold text-codiq-text-secondary">
            {pickup
              ? "اطلب من الزبون رمز الاستلام وأدخله لتسليم الطلب"
              : "أدخل رمز الاستلام الذي يعطيه الزبون للمندوب"}
          </p>
          <div className="flex gap-2">
            <TextField
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
              inputMode="numeric"
              dir="ltr"
              placeholder="0000"
              aria-label="رمز الاستلام"
              className="w-32 text-center text-lg font-bold tracking-[0.3em]"
              data-testid="order-market-code"
            />
            <Button
              type="submit"
              disabled={busy || code.length !== 4}
              data-testid="order-market-handover"
            >
              تأكيد التسليم
            </Button>
          </div>
          <p className="text-xs text-codiq-text-muted">
            المحاولات المتبقّية: {view.handover?.attemptsLeft}
          </p>
        </form>
      ) : null}
      {message ? <Notice kind={message.kind}>{message.text}</Notice> : null}
      {view.cancelReason ? (
        <p
          className="text-sm text-codiq-text-secondary"
          data-testid="order-market-cancel-reason"
        >
          سبب إلغاء الزبون: <b>{view.cancelReason}</b>
        </p>
      ) : null}
      {view.rating ? (
        <div className="space-y-1 text-sm" data-testid="order-market-rating">
          <p className="font-semibold text-codiq-text">
            تقييم الزبون: المتجر {view.rating.storeStars}/5
            {view.rating.deliveryStars ? `، التوصيل ${view.rating.deliveryStars}/5` : ""}
          </p>
          {view.rating.tagLabels.length ? (
            <p className="text-xs text-codiq-text-secondary">
              {view.rating.tagLabels.join("، ")}
            </p>
          ) : null}
          {view.rating.note ? (
            <p className="text-xs text-codiq-text">{view.rating.note}</p>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
