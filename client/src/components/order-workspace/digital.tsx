/**
 * Digital products — on the merchant's order: what was handed over, what is still owed, and the
 * «the money is in» button for a cash or transfer order. A card payment and a completed order
 * hand over by themselves; the panel is absent from an order with nothing digital in it.
 */
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { ReceivedList } from "@/components/digital/received-items";
import { type Scope, type OrderStatus, basePath, api, errorMessage } from "./shared";

type View = {
  owed: number;
  items: { productName: string; kind: "code" | "content"; payload: string }[];
};

function useOrderDigital(scope: Extract<Scope, { kind: "merchant" }>, orderId: string) {
  const url = `${basePath(scope)}/${orderId}/digital`;
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const load = useCallback(
    () =>
      api<View>(url)
        .then(setView)
        .catch(() => setView(null)),
    [url]
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function deliver() {
    setBusy(true);
    try {
      const result = await api<{ delivered: number }>(`${url}/deliver`, { method: "POST" });
      setMessage(
        result.delivered
          ? t("digital.order.handed", { count: result.delivered })
          : t("digital.order.short")
      );
      await load();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return { view, busy, message, deliver };
}

export function OrderDigitalPanel({
  scope,
  orderId,
  orderStatus,
}: {
  scope: Extract<Scope, { kind: "merchant" }>;
  orderId: string;
  orderStatus: OrderStatus;
}) {
  const { view, busy, message, deliver } = useOrderDigital(scope, orderId);
  if (!view || (view.owed === 0 && view.items.length === 0)) return null;
  const closed = orderStatus === "cancelled" || orderStatus === "rejected";
  return (
    <section
      data-testid="order-digital-panel"
      className="space-y-3 rounded-[24px] bg-codiq-surface p-5 shadow-sm sm:p-6"
    >
      <h3 className="text-base font-bold text-codiq-text">{t("digital.order.title")}</h3>
      <p data-testid="order-digital-owed" className="text-sm text-codiq-text-secondary">
        {view.owed ? t("digital.order.owed", { count: view.owed }) : t("digital.order.done")}
      </p>
      {view.owed && !closed ? (
        <div className="space-y-1">
          <Button
            type="button"
            size="sm"
            disabled={busy}
            data-testid="order-digital-deliver"
            onClick={() => void deliver()}
          >
            {t("digital.order.deliver")}
          </Button>
          <p className="text-[11px] text-codiq-text-muted">{t("digital.order.deliverHint")}</p>
        </div>
      ) : null}
      {message ? <p className="text-xs font-bold text-codiq-text">{message}</p> : null}
      {view.items.length ? <ReceivedList items={view.items} /> : null}
    </section>
  );
}
