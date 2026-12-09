/**
 * The orders workspace — detail. Split verbatim from OrderWorkspace.tsx (review batch 7, ت-٢);
 * OrderWorkspace.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  Clock3,
  LoaderCircle,
  CheckCircle2,
  ShieldAlert,
  XCircle,
  ClipboardList,
} from "lucide-react";
import {
  type Scope,
  type DetailMode,
  type Order,
  type OrderStatus,
  api,
  basePath,
  errorMessage,
  ApiError,
  LoadingCard,
  Notice,
  transitions,
  StatusBadge,
  prescriptionBadges,
  formatDate,
  formatAmount,
  statuses,
  labelForActor,
  PAYMENT_METHOD_LABEL,
} from "./shared";
import { OrderMarketPanel } from "./market";
import { OrderInternalPanel } from "./internal";
import { OrderWhatsappPanel } from "./whatsapp";

export function OrderDetail({
  scope,
  mode,
  navigate,
}: {
  scope: Scope;
  mode: DetailMode;
  navigate: (path: string) => void;
}) {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [note, setNote] = useState("");
  // ق-246: the handover facts, typed beside the «قيد التوصيل» button — the one
  // moment the merchant knows which courier has the parcel.
  const [courierName, setCourierName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [courierSuggestions, setCourierSuggestions] = useState<string[]>([]);
  const [pendingDelivery, setPendingDelivery] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<OrderStatus | null>(null);
  const [pendingReview, setPendingReview] = useState<"approved" | "rejected" | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<{ order: Order }>(`${basePath(scope)}/${mode.orderId}`);
      setOrder(result.order);
      setFailure(null);
    } catch (error) {
      setOrder(null);
      setFailure(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [mode.orderId, scope]);
  useEffect(() => {
    void load();
  }, [load]);

  async function reviewPrescription(decision: "approved" | "rejected") {
    if (scope.kind !== "merchant" || !order) return;
    setPendingReview(decision);
    try {
      await api(`${basePath(scope)}/${order.id}/prescription/review`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      await load();
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setPendingReview(null);
    }
  }

  // ق-246: a correction after the fact — the courier's real name, a waybill
  // that arrived later. Refused by the server before the handover stage.
  async function saveDelivery() {
    if (scope.kind !== "merchant" || !order) return;
    setPendingDelivery(true);
    try {
      const result = await api<{ order: Order }>(`${basePath(scope)}/${order.id}/delivery`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          courierName: courierName.trim() || null,
          trackingNumber: trackingNumber.trim() || null,
          expectedVersion: order.version,
        }),
      });
      setOrder((current) => (current ? { ...current, ...result.order } : current));
      setFailure(null);
    } catch (error) {
      const message = errorMessage(error);
      if (error instanceof ApiError && error.code === "ORDER_VERSION_CONFLICT") await load();
      setFailure(message);
    } finally {
      setPendingDelivery(false);
    }
  }
  useEffect(() => {
    if (scope.kind !== "merchant") return;
    api<{ couriers: string[] }>(`${basePath(scope)}/couriers`)
      .then((result) => setCourierSuggestions(result.couriers))
      .catch(() => {
        /* suggestions only */
      });
  }, [scope]);
  useEffect(() => {
    if (order) {
      setCourierName(order.courierName ?? "");
      setTrackingNumber(order.trackingNumber ?? "");
    }
  }, [order?.id, order?.courierName, order?.trackingNumber]);

  async function changeStatus(toStatus: OrderStatus) {
    if (scope.kind !== "merchant" || !order) return;
    setPendingStatus(toStatus);
    try {
      const result = await api<{ order: Order }>(`${basePath(scope)}/${order.id}/status`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          toStatus,
          expectedVersion: order.version,
          note: note.trim() || undefined,
          // ق-246: only the handover edge carries the courier; every other click sends nothing.
          ...(toStatus === "out_for_delivery"
            ? {
                courierName: courierName.trim() || undefined,
                trackingNumber: trackingNumber.trim() || undefined,
              }
            : {}),
        }),
      });
      setOrder(result.order);
      setNote("");
      setFailure(null);
    } catch (error) {
      const message = errorMessage(error);
      if (
        error instanceof ApiError &&
        (error.code === "ORDER_VERSION_CONFLICT" || error.code === "INVALID_ORDER_TRANSITION")
      )
        await load();
      setFailure(message);
    } finally {
      setPendingStatus(null);
    }
  }

  if (loading) return <LoadingCard text="جارٍ تحميل تفاصيل الطلب…" />;
  if (!order)
    return (
      <section className="space-y-4">
        <Notice kind="error">{failure ?? "تعذر تحميل الطلب."}</Notice>
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate(mode.backPath)}
          className="rounded-xl"
        >
          <ArrowRight className="ml-2 h-4 w-4" />
          العودة إلى الطلبات
        </Button>
      </section>
    );
  const allowedTransitions = scope.kind === "merchant" ? transitions[order.status] : [];
  // Phase 20B-1: the server refuses new→processing until the prescription is
  // approved (422 PRESCRIPTION_NOT_APPROVED); the button mirrors that with a
  // disabled state and an explicit reason.
  const prescriptionGateBlocked =
    order.status === "new" && !!order.prescriptionStatus && order.prescriptionStatus !== "approved";
  const prescriptionHasFile =
    order.prescriptionStatus === "pending_review" ||
    order.prescriptionStatus === "approved" ||
    order.prescriptionStatus === "rejected";
  return (
    <section className="space-y-5" dir="rtl">
      {failure ? (
        <Notice kind="error">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{failure}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void load()}
              className="border-[var(--codiq-danger-border)] text-[var(--codiq-danger-hover)]"
            >
              تحديث الحالة
            </Button>
          </div>
        </Notice>
      ) : null}
      <div className="rounded-[26px] bg-[var(--codiq-surface)] p-6 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigate(mode.backPath)}
              className="-mr-2 mb-3 text-[var(--codiq-text-secondary)]"
            >
              <ArrowRight className="ml-1 h-4 w-4" />
              العودة إلى الطلبات
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold text-[var(--codiq-text)]">{order.orderNumber}</h2>
              <StatusBadge status={order.status} />
              {order.prescriptionStatus ? (
                <span
                  data-testid="order-prescription-badge"
                  className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${prescriptionBadges[order.prescriptionStatus].className}`}
                >
                  {prescriptionBadges[order.prescriptionStatus].label}
                </span>
              ) : null}
            </div>
            <p className="mt-2 text-sm text-[var(--codiq-text-muted)]">
              أنشئ في {formatDate(order.createdAt)} · الإصدار التشغيلي {order.version}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--codiq-canvas)] px-4 py-3 text-left">
            <p className="text-[11px] font-bold text-[var(--codiq-text-muted)]">إجمالي الطلب</p>
            <p className="mt-1 font-bold text-[#243855]">{formatAmount(order.totalIqd)}</p>
          </div>
        </div>
        {scope.kind === "merchant" ? (
          <div className="mt-6 rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-4">
            <div className="flex items-center gap-2">
              <Clock3 className="h-4 w-4 text-[var(--codiq-accent)]" />
              <h3 className="text-sm font-bold text-[#344762]">تحديث حالة الطلب</h3>
            </div>
            {allowedTransitions.length ? (
              <>
                <p className="mt-1 text-xs leading-6 text-[var(--codiq-text-muted)]">
                  تظهر الإجراءات المسموح بها لحالة الطلب الحالية فقط. يُمنع النقر المتكرر أثناء
                  الحفظ.
                </p>
                {allowedTransitions.includes("out_for_delivery") ||
                (order.handedOverAt &&
                  order.status !== "cancelled" &&
                  order.status !== "rejected") ? (
                  <div data-testid="delivery-fields" className="mt-4 grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-bold text-[var(--codiq-text-muted)]">
                        شركة التوصيل
                      </span>
                      <input
                        list="courier-suggestions"
                        value={courierName}
                        onChange={(event) => setCourierName(event.target.value)}
                        maxLength={120}
                        className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)] focus:ring-4 focus:ring-[var(--codiq-accent)]/10"
                        placeholder="مثال: شركة الفهد"
                      />
                      <datalist id="courier-suggestions">
                        {courierSuggestions.map((name) => (
                          <option key={name} value={name} />
                        ))}
                      </datalist>
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-bold text-[var(--codiq-text-muted)]">
                        رقم البوليصة
                      </span>
                      <input
                        value={trackingNumber}
                        onChange={(event) => setTrackingNumber(event.target.value)}
                        maxLength={120}
                        className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)] focus:ring-4 focus:ring-[var(--codiq-accent)]/10"
                        placeholder="اختياري"
                      />
                    </label>
                    {order.handedOverAt ? (
                      <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--codiq-text-muted)]">
                        <span>
                          سُلِّم للناقل {new Date(order.handedOverAt).toLocaleString("ar-IQ")}
                          {order.codCollectedAt
                            ? ` · استُلم نقده ${new Date(order.codCollectedAt).toLocaleString("ar-IQ")}`
                            : ""}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pendingDelivery}
                          onClick={() => void saveDelivery()}
                          className="rounded-xl"
                          data-testid="delivery-save"
                        >
                          {pendingDelivery ? (
                            <LoaderCircle className="ml-1 h-3.5 w-3.5 animate-spin" />
                          ) : null}
                          حفظ بيانات التوصيل
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <label className="mt-4 block">
                  <span className="mb-1.5 block text-xs font-bold text-[var(--codiq-text-secondary)]">
                    ملاحظة اختيارية
                  </span>
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={1000}
                    rows={2}
                    className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)] focus:ring-4 focus:ring-[var(--codiq-accent)]/10"
                    placeholder="تظهر في سجل الحالة."
                  />
                </label>
                <div className="mt-4 flex flex-wrap gap-2">
                  {allowedTransitions.map((target) => {
                    const blockedByPrescription =
                      target === "processing" && prescriptionGateBlocked;
                    return (
                      <Button
                        key={target}
                        type="button"
                        disabled={pendingStatus !== null || blockedByPrescription}
                        title={
                          blockedByPrescription
                            ? "لا يمكن بدء المعالجة قبل اعتماد الوصفة الطبية."
                            : undefined
                        }
                        onClick={() => void changeStatus(target)}
                        className={`rounded-xl ${target === "cancelled" || target === "rejected" || target === "returned" ? "bg-[#80584A] hover:bg-[#6E493E]" : "bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"}`}
                      >
                        {pendingStatus === target ? (
                          <LoaderCircle className="ml-2 h-4 w-4 animate-spin" />
                        ) : null}
                        نقل إلى «{statuses[target].label}»
                      </Button>
                    );
                  })}
                </div>
                {prescriptionGateBlocked ? (
                  <p
                    data-testid="prescription-gate-reason"
                    className="mt-3 rounded-xl bg-[var(--codiq-warning-soft)] px-3 py-2 text-xs leading-6 text-[#A76B13]"
                  >
                    «قيد المعالجة» معطّل:{" "}
                    {order.prescriptionStatus === "pending_upload"
                      ? "بانتظار رفع الزبون للوصفة الطبية."
                      : order.prescriptionStatus === "pending_review"
                        ? "الوصفة مرفوعة وتحتاج اعتمادك أدناه."
                        : "الوصفة مرفوضة وبانتظار رفع بديل من الزبون."}{" "}
                    الإلغاء أو الرفض متاحان دون اعتماد.
                  </p>
                ) : null}
              </>
            ) : (
              <Notice kind="info">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4" />
                  هذه حالة نهائية؛ لا توجد انتقالات إضافية.
                </div>
              </Notice>
            )}
          </div>
        ) : (
          <div className="mt-6 rounded-[20px] border border-[var(--codiq-border-strong)] bg-[var(--codiq-canvas)] p-4 text-sm leading-7 text-[#35577F]">
            <div className="flex items-center gap-2 font-bold">
              <ShieldAlert className="h-4 w-4" />
              إشراف للقراءة فقط
            </div>
            <p className="mt-1">لا تتيح لوحة مالك المنصة تغيير حالة الطلب أو إضافة حدث جديد.</p>
          </div>
        )}
      </div>
      {order.prescriptionStatus ? (
        <section
          data-testid="prescription-review-panel"
          className="rounded-[24px] bg-[var(--codiq-surface)] p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#6955B7]" />
              <h3 className="text-base font-bold text-[var(--codiq-text)]">الوصفة الطبية</h3>
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${prescriptionBadges[order.prescriptionStatus].className}`}
              >
                {prescriptionBadges[order.prescriptionStatus].label}
              </span>
            </div>
            {scope.kind === "merchant" && order.prescriptionStatus === "pending_review" ? (
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={pendingReview !== null}
                  data-testid="prescription-approve"
                  onClick={() => void reviewPrescription("approved")}
                  className="rounded-xl bg-[var(--codiq-success)] hover:bg-[var(--codiq-success-hover)]"
                >
                  {pendingReview === "approved" ? (
                    <LoaderCircle className="ml-1 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="ml-1 h-3.5 w-3.5" />
                  )}
                  اعتماد الوصفة
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={pendingReview !== null}
                  data-testid="prescription-reject"
                  onClick={() => void reviewPrescription("rejected")}
                  className="rounded-xl bg-[#A8433A] hover:bg-[#8E3730]"
                >
                  {pendingReview === "rejected" ? (
                    <LoaderCircle className="ml-1 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="ml-1 h-3.5 w-3.5" />
                  )}
                  رفض الوصفة
                </Button>
              </div>
            ) : null}
          </div>
          {prescriptionHasFile && scope.kind === "merchant" ? (
            <img
              src={`${basePath(scope)}/${order.id}/prescription`}
              alt="الوصفة الطبية المرفوعة"
              className="mt-4 max-h-72 rounded-2xl border border-[var(--codiq-border)] object-contain"
            />
          ) : null}
          {prescriptionHasFile && scope.kind === "platform" ? (
            <p className="mt-3 text-sm leading-6 text-[var(--codiq-text-muted)]">
              ملف الوصفة يُعرض لتاجر المتجر وطاقمه حصراً — خصوصية بيانات طبية.
            </p>
          ) : null}
          {!prescriptionHasFile ? (
            <p className="mt-3 text-sm leading-6 text-[var(--codiq-text-muted)]">
              لم يرفع الزبون الوصفة بعد؛ يظهر الملف هنا فور رفعه.
            </p>
          ) : null}
          {order.prescriptionStatus === "rejected" ? (
            <p className="mt-3 text-xs leading-6 text-[var(--codiq-danger)]">
              الوصفة الأخيرة مرفوضة — يمكن للزبون رفع وصفة بديلة من صفحة طلبه.
            </p>
          ) : null}
        </section>
      ) : null}
      {/* MD-1: internal notes + tags. Merchant scope only — the platform overview
        stays a read-only mirror and never carries the merchant's private labels. */}
      {scope.kind === "merchant" ? (
        <>
          <OrderMarketPanel
            scope={scope}
            orderId={order.id}
            orderStatus={order.status}
            fulfilment={order.fulfilment}
            onChanged={() => void load()}
          />
          <OrderInternalPanel scope={scope} orderId={order.id} />
        </>
      ) : null}
      {/* WA-1 (ق-131/ق-139): merchant scope only, like the notes. */}
      {scope.kind === "merchant" ? (
        <OrderWhatsappPanel scope={scope} orderId={order.id} orderStatus={order.status} />
      ) : null}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.75fr)]">
        <div className="space-y-5">
          <section className="rounded-[24px] bg-[var(--codiq-surface)] p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-[var(--codiq-text)]">بنود الطلب</h3>
            <div className="mt-4 divide-y divide-[var(--codiq-border)]">
              {order.items?.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold text-[#344761]">{item.productName}</p>
                    <p className="mt-1 text-xs text-[var(--codiq-text-muted)]">
                      {item.sku ? `SKU: ${item.sku} · ` : ""}الكمية: {item.quantity} ×{" "}
                      {formatAmount(item.unitPriceIqd)}
                    </p>
                    {item.addons?.length ? (
                      <p
                        className="mt-1 text-xs font-semibold text-[var(--codiq-accent)]"
                        data-testid="order-line-addons"
                      >
                        +{" "}
                        {item.addons
                          .map((addon) => `${addon.name} (${formatAmount(addon.priceIqd)})`)
                          .join("، ")}
                      </p>
                    ) : null}
                  </div>
                  <p className="shrink-0 font-bold text-[#344761]">
                    {formatAmount(item.lineTotalIqd)}
                  </p>
                </div>
              ))}
              {!order.items?.length ? (
                <p className="py-3 text-sm text-[#7A879A]">لا توجد بنود مسجلة لهذا الطلب.</p>
              ) : null}
            </div>
            <div className="mt-4 space-y-2 border-t border-[var(--codiq-border)] pt-4 text-sm">
              <div className="flex justify-between text-[var(--codiq-text-muted)]">
                <span>المجموع الفرعي</span>
                <span>{formatAmount(order.subtotalIqd)}</span>
              </div>
              <div className="flex justify-between text-[var(--codiq-text-muted)]">
                <span>{order.fulfilment === "pickup" ? "استلام من المتجر" : "التوصيل"}</span>
                <span>{formatAmount(order.deliveryFeeIqd)}</span>
              </div>
              <div className="flex justify-between text-[var(--codiq-text-muted)]">
                <span>الخصم{order.couponCode ? ` — كوبون ${order.couponCode}` : ""}</span>
                <span>{formatAmount(order.discountIqd)}</span>
              </div>
              {order.loyaltyDiscountIqd > 0 ? (
                <div className="flex justify-between text-[var(--codiq-text-muted)]">
                  <span>
                    خصم النقاط
                    {order.loyaltyPointsSpent ? ` — ${order.loyaltyPointsSpent} نقطة` : ""}
                  </span>
                  <span>{formatAmount(order.loyaltyDiscountIqd)}</span>
                </div>
              ) : null}
              {order.platformDiscountIqd ? (
                <div
                  className="flex justify-between text-[var(--codiq-text-muted)]"
                  data-testid="order-platform-discount"
                >
                  <span>كوبون السوق — تتحمّله المنصّة وتدفعه لك</span>
                  <span>{formatAmount(order.platformDiscountIqd)}</span>
                </div>
              ) : null}
              <div className="flex justify-between pt-1 font-bold text-[var(--codiq-text)]">
                <span>الإجمالي</span>
                <span>{formatAmount(order.totalIqd)}</span>
              </div>
            </div>
          </section>
          <section className="rounded-[24px] bg-[var(--codiq-surface)] p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-[var(--codiq-text)]">سجل الحالة</h3>
            <div className="mt-5 space-y-0">
              {order.statusEvents?.map((event, index) => (
                <div key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
                  <div className="relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--codiq-accent-soft)] text-[var(--codiq-accent)]">
                    <ClipboardList className="h-3.5 w-3.5" />
                  </div>
                  {index < (order.statusEvents?.length ?? 0) - 1 ? (
                    <div className="absolute right-[13px] top-7 h-[calc(100%-16px)] w-px bg-[var(--codiq-border-strong)]" />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#364963]">
                        {event.fromStatus ? `${statuses[event.fromStatus].label} ← ` : ""}
                        {statuses[event.toStatus].label}
                      </span>
                      <span className="text-[11px] text-[var(--codiq-text-muted)]">
                        {labelForActor(event.actorKind)} · {formatDate(event.createdAt)}
                      </span>
                    </div>
                    {event.note ? (
                      <p className="mt-1 text-sm leading-6 text-[var(--codiq-text-muted)]">
                        {event.note}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
              {!order.statusEvents?.length ? (
                <p className="text-sm text-[#7A879A]">لا توجد أحداث حالة مسجلة بعد.</p>
              ) : null}
            </div>
          </section>
        </div>
        <aside className="space-y-5">
          <section className="rounded-[24px] bg-[var(--codiq-surface)] p-5 shadow-sm">
            <h3 className="text-base font-bold text-[var(--codiq-text)]">بيانات المستلم</h3>
            <div className="mt-4 space-y-3 text-sm">
              <p>
                <span className="block text-[11px] font-bold text-[#8995A8]">الاسم</span>
                <span className="mt-1 block font-semibold text-[var(--codiq-text-secondary)]">
                  {order.customerName}
                </span>
              </p>
              {order.customerEmail ? (
                <p>
                  <span className="block text-[11px] font-bold text-[#8995A8]">البريد</span>
                  <span className="mt-1 block font-semibold text-[var(--codiq-text-secondary)]">
                    {order.customerEmail}
                  </span>
                </p>
              ) : null}
              {order.recipientPhone ? (
                <p>
                  <span className="block text-[11px] font-bold text-[#8995A8]">الهاتف</span>
                  <span className="mt-1 block font-semibold text-[var(--codiq-text-secondary)]">
                    {order.recipientPhone}
                  </span>
                </p>
              ) : null}
              <p data-testid="order-payment">
                <span className="block text-[11px] font-bold text-[var(--codiq-text-muted)]">
                  الدفع
                </span>
                <span className="mt-1 block font-semibold text-[var(--codiq-text)]">
                  {PAYMENT_METHOD_LABEL[order.paymentMethodCode ?? ""] ??
                    order.paymentMethodCode ??
                    "—"}
                  {order.paymentStatus === "awaiting_transfer" ? (
                    <span className="mr-2 rounded-full bg-[var(--codiq-warning-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--codiq-warning)]">
                      بانتظار التحويل
                    </span>
                  ) : order.paymentStatus === "awaiting_payment" ? (
                    <span
                      className="mr-2 rounded-full bg-[var(--codiq-warning-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--codiq-warning)]"
                      data-testid="order-awaiting-payment"
                    >
                      بانتظار الدفع الإلكترونيّ — لا تجهّزه بعد
                    </span>
                  ) : order.paymentStatus === "paid" ? (
                    <span className="mr-2 rounded-full bg-[var(--codiq-success-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--codiq-success)]">
                      مدفوع
                    </span>
                  ) : order.paymentStatus === "instalments" ? (
                    <span className="mr-2 rounded-full bg-[var(--codiq-success-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--codiq-success)]">
                      بالأقساط — اجمع التوصيل فقط
                    </span>
                  ) : order.paymentStatus === "refunded" ? (
                    <span className="mr-2 rounded-full bg-[var(--codiq-neutral-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--codiq-text-secondary)]">
                      أُعيد المبلغ
                    </span>
                  ) : null}
                </span>
              </p>
              {order.customerNote ? (
                <p data-testid="order-customer-note" className="rounded-2xl bg-[#FFFBF4] p-3.5">
                  <span className="block text-[11px] font-bold text-[#A9741F]">ملاحظة الزبون</span>
                  <span className="mt-1 block whitespace-pre-wrap font-semibold leading-6 text-[var(--codiq-warning)]">
                    {order.customerNote}
                  </span>
                </p>
              ) : null}
              {order.shippingGovernorate || order.shippingAddressLine1 ? (
                <p>
                  <span className="block text-[11px] font-bold text-[#8995A8]">عنوان التسليم</span>
                  <span className="mt-1 block font-semibold leading-6 text-[var(--codiq-text-secondary)]">
                    {[
                      order.shippingGovernorate,
                      order.shippingAddressLine1,
                      order.shippingAddressLine2,
                    ]
                      .filter(Boolean)
                      .join("، ")}
                  </span>
                </p>
              ) : (
                <p className="text-xs leading-6 text-[var(--codiq-text-muted)]">
                  لا توجد بيانات عنوان مسجلة لهذا الطلب.
                </p>
              )}
            </div>
          </section>
          <section className="rounded-[24px] bg-[var(--codiq-surface)] p-5 shadow-sm">
            <h3 className="text-base font-bold text-[var(--codiq-text)]">بيانات تشغيلية</h3>
            <div className="mt-4 space-y-3 text-sm">
              <p>
                <span className="block text-[11px] font-bold text-[#8995A8]">حالة الدفع</span>
                <span className="mt-1 block font-semibold text-[var(--codiq-text-secondary)]">
                  {order.paymentStatus}
                </span>
              </p>
              <p>
                <span className="block text-[11px] font-bold text-[#8995A8]">مصدر الطلب</span>
                <span className="mt-1 block font-semibold text-[#40536D]">{order.source}</span>
              </p>
              {scope.kind === "platform" && order.store ? (
                <>
                  <p>
                    <span className="block text-[11px] font-bold text-[#8995A8]">المتجر</span>
                    <span className="mt-1 block font-semibold text-[var(--codiq-text-secondary)]">
                      {order.store.name}
                    </span>
                  </p>
                  <p>
                    <span className="block text-[11px] font-bold text-[#8995A8]">التاجر</span>
                    <span className="mt-1 block font-semibold text-[var(--codiq-text-secondary)]">
                      {order.store.merchant?.businessName ?? "—"}
                    </span>
                  </p>
                </>
              ) : null}
            </div>
          </section>
        </aside>
      </div>
    </section>
  );
}
