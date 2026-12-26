/**
 * One order on a page. ق-471: what he acts on comes first — the number, where it stands, the
 * call, the papers and the next step — then what was bought and for whom, then everything else.
 */
import { useCallback, useEffect, useState } from "react";
import { AboutCard } from "./about-card";
import { ContactCard } from "./contact-card";
import { OrderDigitalPanel } from "./digital";
import { FailedWithRetry } from "./failed-with-retry";
import { OrderInternalPanel } from "./internal";
import { ItemsCard } from "./items-card";
import { OrderMarketPanel } from "./market";
import { MessageCard } from "./message-card";
import { MoveCard } from "./move-card";
import { BackToOrders, OrderHead } from "./order-head";
import { PrescriptionCard } from "./prescription-card";
import { RecipientCard } from "./recipient-card";
import { StatusHistory } from "./status-history";
import { TillReturnsCard } from "./till-returns";
import { OrderWhatsappPanel } from "./whatsapp";
import { api, ApiError, basePath, errorMessage, LoadingCard, Notice } from "./shared";
import type { DetailMode, Order, Scope } from "./shared";
import { t } from "@/i18n";
import { useMay } from "@/lib/may";

type Props = { scope: Scope; mode: DetailMode; navigate: (path: string) => void };

/** Someone else moved it meanwhile: the page reads it again, and says so. */
const STALE = ["ORDER_VERSION_CONFLICT", "INVALID_ORDER_TRANSITION"];

function useOrder(scope: Scope, orderId: string) {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<{ order: Order }>(`${basePath(scope)}/${orderId}`);
      setOrder(result.order);
      setFailure(null);
    } catch (error) {
      setOrder(null);
      setFailure(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [orderId, scope]);
  useEffect(() => {
    void load();
  }, [load]);
  const write = useCallback(
    async (send: () => Promise<{ order: Partial<Order> }>) => {
      try {
        const result = await send();
        setOrder((current) => current && { ...current, ...result.order });
        setFailure(null);
        return true;
      } catch (error) {
        if (error instanceof ApiError && STALE.includes(error.code)) await load();
        setFailure(errorMessage(error));
        return false;
      }
    },
    [load]
  );
  return { order, loading, failure, setFailure, load, write };
}

export function OrderDetail({ scope, mode, navigate }: Props) {
  const { order, loading, failure, setFailure, load, write } = useOrder(scope, mode.orderId);
  const may = useMay();
  const onBack = () => navigate(mode.backPath);
  if (loading) return <LoadingCard text={t("orderPage.loading")} />;
  if (!order)
    return (
      <section className="space-y-4">
        <Notice kind="error">{failure ?? t("orderPage.failed")}</Notice>
        <BackToOrders onBack={onBack} />
      </section>
    );
  const merchant = scope.kind === "merchant" ? scope : null;
  return (
    <section className="space-y-5">
      <FailedWithRetry words={failure} label={t("orderPage.refresh")} onRetry={() => void load()} />
      <OrderHead order={order} scope={scope} onBack={onBack}>
        {merchant && may("orders.update") ? (
          <>
            <ContactCard order={order} scope={merchant} write={write} />
            <MoveCard order={order} scope={merchant} write={write} />
          </>
        ) : null}
      </OrderHead>
      <PrescriptionCard order={order} scope={scope} onReviewed={load} onFailure={setFailure} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.75fr)]">
        <ItemsCard order={order} storeSlug={merchant?.storeSlug} />
        <RecipientCard order={order} />
      </div>
      {merchant ? <StorePanels order={order} scope={merchant} load={load} /> : null}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.75fr)]">
        <StatusHistory
          events={order.statusEvents ?? []}
          marks={order.contact?.marks}
          fulfilment={order.fulfilment}
        />
        <AboutCard order={order} scope={scope} />
      </div>
    </section>
  );
}

type StoreScope = Extract<Scope, { kind: "merchant" }>;
type PanelProps = { order: Order; scope: StoreScope; load: () => Promise<void> };

/** What the store alone sees and does on its order. */
function StorePanels({ order, scope, load }: PanelProps) {
  const may = useMay();
  const at = { orderId: order.id, orderStatus: order.status };
  return (
    <>
      {order.source === "pos" ? (
        <TillReturnsCard storeSlug={scope.storeSlug} orderId={at.orderId} status={at.orderStatus} />
      ) : null}
      <OrderDigitalPanel scope={scope} {...at} />
      {may("messages.reply") ? <MessageCard order={order} storeSlug={scope.storeSlug} /> : null}
      <OrderMarketPanel
        scope={scope}
        {...at}
        viaMarket={order.viaMarket}
        fulfilment={order.fulfilment}
        onChanged={() => void load()}
      />
      {/* WA-1 (ق-131/ق-139), MD-1: the store's own; the platform's mirror never sees them. */}
      <OrderWhatsappPanel scope={scope} {...at} courierName={order.courierName ?? null} />
      <OrderInternalPanel scope={scope} orderId={order.id} />
    </>
  );
}
