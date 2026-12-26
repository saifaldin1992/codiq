import "@/i18n/for-customer-orders"; // first: its words
import { ReorderNotice } from "@/components/storefront/reorder-notice";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import {
  ArrowRight,
  CheckCircle2,
  CircleX,
  Clock3,
  PackageSearch,
  ReceiptText,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import { Button, buttonLook } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useStorefront } from "@/components/StorefrontProvider";
import { GuestPasswordCard } from "@/components/GuestPasswordCard";
import { EmptyState, ErrorState, LoadingState } from "@/components/StorefrontStates";
import { CustomerOrder, errorMessage, formatIqd, storefrontApi } from "@/lib/storefront-api";
import { useReorder } from "@/lib/use-reorder";
import { OrderStatusTimeline } from "@/components/OrderStatusTimeline";
import { orderDateTime, orderStatusLabel } from "@/lib/customer-order-status";
import { CustomerInvoiceButton } from "@/components/order-print/customer-invoice";
import { PrescriptionSection } from "@/components/storefront/order/prescription-section";
import { StorefrontDigitalItems } from "@/components/digital/received-items";
import { RequestReturnPanel } from "@/components/storefront/request-return-panel";
import { CancelOrderSection } from "@/components/storefront/order/cancel-order-section";
import { DeliveryCard } from "@/components/storefront/order/delivery-card";
import { Notice } from "@/components/ui/notice";
import { usePageName } from "@/hooks/usePageName";
import { t } from "@/i18n";
import { lineName } from "@/lib/line-name";
import { iqd } from "@/lib/locale";

/** An order on its way has the clock; the others the mark of how they ended. */
const STATUS_ICON: Record<string, LucideIcon> = {
  completed: CheckCircle2,
  cancelled: CircleX,
  rejected: CircleX,
  returned: RotateCcw,
};

export default function CustomerOrderDetailPage() {
  const { storeSlug, orderId } = useParams<{ storeSlug: string; orderId: string }>();
  const { customer, loading: storefrontLoading } = useStorefront();
  const [, navigate] = useLocation();
  // CD-1c: one-click reorder, shared with the orders list.
  const { reorder, pendingOrderId, inlineNotice } = useReorder();
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  usePageName(order?.orderNumber);
  // ق-483: an order already on the screen stays there while it is read again.
  const load = useCallback(async () => {
    if (!customer) return;
    try {
      const result = await storefrontApi.order(storeSlug, orderId);
      setOrder(result.order);
      setPageError(null);
    } catch (error) {
      setPageError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [customer, orderId, storeSlug]);
  useEffect(() => {
    setOrder(null);
    setLoading(true);
    void load();
  }, [load]);
  if (storefrontLoading || (loading && customer))
    return <LoadingState label="جارٍ تحميل تفاصيل الطلب…" />;
  if (!customer)
    return (
      <EmptyState
        title="سجّل الدخول لعرض الطلب"
        detail="تفاصيل الطلب متاحة لصاحب الحساب فقط داخل المتجر الحالي."
        action={{
          label: "تسجيل الدخول",
          onClick: () =>
            navigate(
              `/store/${storeSlug}/account/login?returnTo=${encodeURIComponent(`/store/${storeSlug}/account/orders/${orderId}`)}`
            ),
        }}
      />
    );
  if (!order)
    return <ErrorState message={pageError ?? t("orders.notFound")} retry={() => void load()} />;
  const StatusIcon = STATUS_ICON[order.status] ?? Clock3;
  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <Link
        href={`/store/${storeSlug}/account/orders`}
        className="inline-flex items-center gap-2 text-sm font-bold text-codiq-text-muted hover:text-codiq-accent"
      >
        <ArrowRight className="h-4 w-4" />
        العودة إلى طلباتي
      </Link>
      <div className="rounded-[28px] bg-codiq-brand-deep p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div>
            <p className="text-sm font-bold text-white/70">رقم الطلب</p>
            <h1 className="mt-2 text-2xl font-black sm:text-3xl">{order.orderNumber}</h1>
            <p className="mt-2 text-sm text-white/75">{orderDateTime(order.createdAt)}</p>
          </div>
          <span className="inline-flex h-fit items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-black">
            <StatusIcon className="h-4 w-4" />
            {orderStatusLabel(order.status, order.fulfilment === "pickup")}
          </span>
        </div>
      </div>
      <Notice tone="danger">{pageError}</Notice>
      <GuestPasswordCard />
      <PrescriptionSection slug={storeSlug} order={order} onChanged={load} />
      <StorefrontDigitalItems storeSlug={storeSlug} orderId={order.id} />
      <CancelOrderSection slug={storeSlug} order={order} onCancelled={load} />
      <DeliveryCard order={order} />
      <div className="grid gap-6 md:grid-cols-[1fr_300px]">
        <Card look="lg line">
          <div className="flex items-center gap-2">
            <ReceiptText className="h-5 w-5 text-codiq-accent" />
            <h2 className="font-black text-codiq-text">المنتجات</h2>
          </div>
          <div className="mt-5 divide-y divide-codiq-neutral-soft">
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between gap-4 py-4 first:pt-0">
                <div>
                  <p className="font-black text-codiq-text-secondary">
                    {lineName(item.productName, item.variantName)}
                  </p>
                  <p className="mt-1 text-xs text-codiq-text-muted">
                    {item.quantity} × {iqd(item.unitPriceIqd)}
                  </p>
                </div>
                <strong className="shrink-0 text-sm text-codiq-accent-strong">
                  {iqd(item.lineTotalIqd)}
                </strong>
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-2 border-t border-codiq-border pt-4 text-sm">
            <div className="flex justify-between text-codiq-text-muted">
              <span>مجموع المنتجات</span>
              <span>{iqd(order.subtotalIqd)}</span>
            </div>
            {order.discountIqd > 0 ? (
              <div className="flex justify-between text-codiq-success">
                <span>الخصم{order.couponCode ? ` (${order.couponCode})` : ""}</span>
                <span>-{iqd(order.discountIqd)}</span>
              </div>
            ) : null}
            {/* ق-205: the points he spent are a term of the total he is about to hand the courier — without this row the page's own arithmetic is short by exactly what he redeemed. */}
            {order.loyaltyDiscountIqd > 0 ? (
              <div
                data-testid="order-loyalty-line"
                className="flex justify-between text-codiq-success"
              >
                <span>
                  خصم النقاط
                  {order.loyaltyPointsSpent
                    ? ` — ${formatIqd.format(order.loyaltyPointsSpent)} نقطة`
                    : ""}
                </span>
                <span>-{iqd(order.loyaltyDiscountIqd)}</span>
              </div>
            ) : null}
            {order.platformDiscountIqd ? (
              <div
                data-testid="order-platform-discount-line"
                className="flex justify-between text-codiq-success"
              >
                <span>كوبون السوق</span>
                <span>-{iqd(order.platformDiscountIqd)}</span>
              </div>
            ) : null}
            <div className="flex justify-between text-codiq-text-muted">
              <span>{order.fulfilment === "pickup" ? t("pickup.self") : "التوصيل"}</span>
              <span>{iqd(order.deliveryFeeIqd)}</span>
            </div>
            <div className="flex justify-between pt-1 text-base">
              <span className="font-bold text-codiq-text-secondary">الإجمالي</span>
              <strong className="text-codiq-accent">{iqd(order.totalIqd)}</strong>
            </div>
          </div>
        </Card>
        <Card as="aside" look="lg line">
          <div className="flex items-center gap-2">
            <Clock3 className="h-5 w-5 text-codiq-accent" />
            <h2 className="font-black text-codiq-text">مسار الطلب</h2>
          </div>
          <OrderStatusTimeline
            events={order.statusEvents}
            pickup={order.fulfilment === "pickup"}
          />
          <p className="mt-6 rounded-2xl bg-codiq-canvas p-3 text-xs leading-5 text-codiq-text-muted">
            {t("orders.path.hint")}
          </p>
        </Card>
      </div>
      <ReorderNotice>{inlineNotice}</ReorderNotice>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {/* CD-1c: rebuild this order into the cart in one click — best effort, with an honest skipped list. */}
        <Button
          type="button"
          data-testid="reorder-button"
          disabled={pendingOrderId === order.id}
          className="bg-codiq-accent font-black hover:bg-codiq-accent-hover"
          onClick={() => void reorder(order.id)}
        >
          <RotateCcw className="ml-2 h-4 w-4" />
          {pendingOrderId === order.id ? "جارٍ الإضافة…" : "اطلبه مجدداً"}
        </Button>
        <RequestReturnPanel slug={storeSlug} order={order} />
        <CustomerInvoiceButton storeSlug={storeSlug} order={order} />
        {/* CD-1a: the public tracking page, shareable with whoever will receive the order. */}
        <Link
          href={`/store/${storeSlug}/track`}
          className={buttonLook({ variant: "outline-accent", size: "sm" })}
        >
          <PackageSearch className="h-4 w-4" />
          أين طلبي؟ تتبّع بدون تسجيل دخول
        </Link>
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate(`/store/${storeSlug}`)}
        >
          متابعة التسوق
        </Button>
      </div>
    </section>
  );
}
