/**
 * The orders workspace — shared. Split verbatim from OrderWorkspace.tsx (review batch 7, ت-٢);
 * OrderWorkspace.tsx re-exports what it always exported.
 */
import { t } from "@/i18n";
import type { Contact, RowMark } from "./contact";
import type { NumberMark } from "./number-mark";
import { StatusIcon } from "./status-icon";
import { DashboardApiError as ApiError, dashboardFetch } from "@/lib/dashboard-api";
import { dateTimeFormat as dateTime, iqd } from "@/lib/locale";
import type { RequestOptions } from "@/lib/net";
import type { LineDiscount, OrderReceived } from "./money-extras";
import type { DeliveryRecord } from "@/lib/delivery-record";
import type { ReliabilityRecord } from "@/lib/customer-reliability";
import { LoadingSkeleton } from "@/components/ui/skeleton";
export { ApiError };
import {
  ORDER_TRANSITIONS,
  TERMINAL_ORDER_STATUSES,
  type OrderStatus,
} from "@shared/orders/transitions";
import { Badge } from "@/components/ui/badge";

export type { OrderStatus };

// `dashboardBase` on the platform scope: the workspace is mounted in TWO shells (owner, platform
// staff). The detail link must stay inside whichever mounted it — ق-171 (staff → owner shell).
export type Scope =
  | { kind: "merchant"; storeSlug: string; dashboardBase?: string }
  | { kind: "platform"; dashboardBase?: string };

export type OrderEvent = {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  actorKind: string;
  actorId: string | null;
  note: string | null;
  reasonCode?: string | null;
  createdAt: string;
};

/** Marketplace M5: `addons` are the paid extras already inside unitPriceIqd, named so the merchant packs them. */
export type OrderLine = LineDiscount & {
  id: string;
  productId: string | null;
  sku: string | null;
  productName: string;
  variantName?: string | null;
  quantity: number;
  unitPriceIqd: number;
  lineTotalIqd: number;
  addons?: { name: string; priceIqd: number }[];
  imageId?: string | null; // ق-481: the product's first picture, on the order's page
};

type PrescriptionStatus = "pending_upload" | "pending_review" | "approved" | "rejected";

export type Order = OrderReceived & {
  /** Marketplace M5: delivery | pickup. */
  fulfilment?: string;
  // q-246: the parcel after the shelf. NULL until the merchant records them.
  courierName: string | null;
  trackingNumber: string | null;
  deliveryStage?: string | null; // ع-1: the stage beside the status (list rows)
  codesOwed?: boolean; // ق-432: paid for and still owed codes
  numberMark?: NumberMark | null; // ق-515: whether a code confirmed his number
  contactMark?: RowMark; // ق-473: what the customer said (list rows)
  contact?: Contact; // and the whole record, on the order's page
  deliveryRecord?: DeliveryRecord | null; // ج-12: the phone's record at this store's door
  reliability?: ReliabilityRecord | null; // ق-365: across the platform, top plan only
  handedOverAt: string | null;
  codCollectedAt: string | null;
  codRefundedAt?: string | null; // ق-413: a returned order's cash went back to the shopper
  id: string;
  storeId: string;
  orderNumber: string;
  status: OrderStatus;
  customerName: string;
  customerId: string | null;
  buyerHasAccount?: boolean; // ق-481: he can read a message of the store's
  customerEmail: string | null;
  recipientPhone: string | null;
  secondPhone?: string | null; // ق-526
  customerNote: string | null;
  shippingGovernorate: string | null;
  shippingAddressLine1: string | null;
  shippingAddressLine2: string | null;
  shippingLandmark?: string | null; // ق-470
  subtotalIqd: number;
  deliveryFeeIqd: number;
  discountIqd: number;
  couponCode?: string | null;
  prescriptionStatus?: PrescriptionStatus | null;
  // MD-1: internal labels — merchant list rows only; platform and shopper payloads omit them.
  internalTags?: string[];
  totalIqd: number;
  loyaltyPointsSpent: number;
  loyaltyDiscountIqd: number;
  platformDiscountIqd?: number;
  paymentStatus: string;
  paymentMethodCode?: string;
  source: string;
  viaMarket?: boolean;
  version: number;
  statusUpdatedAt: string;
  createdAt: string;
  items?: OrderLine[];
  statusEvents?: OrderEvent[];
  store?: {
    id?: string;
    slug: string;
    name: string;
    merchant?: { id: string; businessName: string };
  };
};

// ---------- MD-1: internal notes, internal tags, bulk transitions ----------
export type OrderNote = {
  id: string;
  authorKind: string;
  authorId: string;
  authorName?: string | null;
  body: string;
  createdAt: string;
};

type BulkResult = {
  orderId: string;
  ok: boolean;
  code: string;
  orderNumber?: string;
  message?: string;
};

export type BulkSummary = {
  toStatus: OrderStatus;
  requested: number;
  succeeded: number;
  failed: number;
  results: BulkResult[];
};

export const BULK_ORDER_LIMIT = 50;

export const ORDER_TAGS_MAX_COUNT = 8;

export const ORDER_TAG_MAX_LENGTH = 24;

export const ORDER_NOTE_MAX_LENGTH = 2000;

/**
 * Per-order failure reasons for the bulk summary. Every code below is one the server can attach to
 * a SINGLE order inside a batch; anything unmapped falls back to the server's own message, so this
 * table is a nicety, not a contract. Request-level refusals (INVALID_BULK_SELECTION,
 * BULK_LIMIT_EXCEEDED, INVALID_ORDER_STATUS, INVALID_ORDER_NOTE, and the guard codes) never reach
 * this table — they fail the whole call and surface through `errorMessage`.
 */
export const bulkFailureLabels: Record<string, string> = {
  INVALID_ORDER_TRANSITION: "الانتقال غير مسموح من حالة الطلب الحالية.",
  ORDER_VERSION_CONFLICT: "تغيّر الطلب من جهاز آخر — أعِد المحاولة بعد التحديث.",
  INVALID_ORDER_VERSION: "تعذّرت قراءة الطلب كما هو الآن — حدّث القائمة وأعِد المحاولة.",
  PRESCRIPTION_NOT_APPROVED: "بانتظار اعتماد الوصفة الطبية قبل المعالجة.",
  RESOURCE_NOT_FOUND: "الطلب غير موجود ضمن هذا المتجر.",
  INSUFFICIENT_AVAILABLE_STOCK: "المخزون المحجوز لم يعد كافياً لإكمال الطلب.",
  PLAN_LIMIT_EXCEEDED: "حدّ الباقة الحالية لا يسمح بإتمام هذا الإجراء.",
};

/** One status, or a view of several: what needs an action, and (ق-473) who has not said yes. */
type ListPreset = "action-needed" | "unconfirmed";
export type StatusFilter = OrderStatus | "" | ListPreset;

export type ListMode = {
  kind: "list";
  title: string;
  status?: OrderStatus;
  preset?: ListPreset;
};

export type DetailMode = { kind: "detail"; orderId: string; backPath: string };

export type Mode = ListMode | DetailMode;

/** «codes-owed» (ق-432): paid for and still owed codes, whatever its status is. */
export const ACTION_NEEDED_STATUSES: readonly string[] = ["new", "processing", "codes-owed"];

export const statuses: Record<OrderStatus, { label: string; className: string }> = {
  new: { label: "جديدة", className: "bg-codiq-accent-soft text-codiq-accent-hover" },
  processing: { label: "قيد المعالجة", className: "bg-codiq-warning-soft text-codiq-warning" },
  preparation: { label: "قيد التجهيز", className: "bg-codiq-accent-soft text-codiq-highlight" },
  out_for_delivery: { label: "قيد التوصيل", className: "bg-codiq-success-soft text-codiq-success" },
  completed: {
    label: "مكتملة",
    className: "bg-codiq-success-soft text-codiq-success",
  },
  cancelled: { label: "ملغاة", className: "bg-codiq-danger-soft text-codiq-danger-on-soft" },
  rejected: { label: "مرفوضة", className: "bg-codiq-danger-soft text-codiq-danger" },
  returned: { label: "مرتجعة", className: "bg-codiq-danger-soft text-codiq-danger-on-soft" },
};

// ق-364: the state machine is shared/orders/transitions.ts, the one the server enforces.
export { ORDER_TRANSITIONS as transitions, TERMINAL_ORDER_STATUSES as TERMINAL_STATUSES };

// Phase 20B-1: prescription review states on the merchant order detail.
export const prescriptionBadges: Record<PrescriptionStatus, { label: string; className: string }> =
  {
    pending_upload: {
      label: "بانتظار رفع الوصفة",
      className: "bg-codiq-warning-soft text-codiq-warning",
    },
    pending_review: {
      label: "وصفة قيد المراجعة",
      className: "bg-codiq-accent-soft text-codiq-accent-hover",
    },
    approved: {
      label: "وصفة معتمدة",
      className: "bg-codiq-success-soft text-codiq-success",
    },
    rejected: { label: "وصفة مرفوضة", className: "bg-codiq-danger-soft text-codiq-danger" },
  };

export function basePath(scope: Scope) {
  return scope.kind === "merchant"
    ? `/api/merchant/stores/${encodeURIComponent(scope.storeSlug)}/orders`
    : "/api/platform/orders";
}

export function detailPath(scope: Scope, orderId: string) {
  return scope.kind === "merchant"
    ? `${scope.dashboardBase ?? `/merchant/stores/${encodeURIComponent(scope.storeSlug)}/dashboard`}/orders/${orderId}`
    : `${scope.dashboardBase ?? "/platform/dashboard"}/orders/${orderId}`;
}

export function labelForActor(kind: string) {
  return kind === "merchant"
    ? "التاجر"
    : kind === "platform_owner"
      ? "مالك المنصة"
      : kind === "staff"
        ? "موظف المتجر"
        : kind === "system"
          ? "النظام"
          : "زبون";
}

export function formatAmount(value: number) {
  return iqd(value);
}

export function formatDate(value: string) {
  return dateTime.format(new Date(value));
}

export const api = <T,>(url: string, init?: RequestOptions) =>
  dashboardFetch<T>(url, init, "تعذر إتمام طلب الأوامر.");

/** ق-525: an order its buyer collects is «جاهز للاستلام» where another is «قيد التوصيل». */
export const statusWords = (status: OrderStatus, fulfilment?: string) =>
  fulfilment === "pickup" && status === "out_for_delivery"
    ? t("pickupOrder.ready")
    : statuses[status].label;

type StatusProps = { status: OrderStatus; fulfilment?: string };

export function StatusBadge({ status, fulfilment }: StatusProps) {
  const config = statuses[status];
  return (
    <Badge className={config.className}>
      <StatusIcon status={status} />
      {statusWords(status, fulfilment)}
    </Badge>
  );
}

export function Notice({
  kind = "info",
  children,
}: {
  kind?: "info" | "error" | "success";
  children: React.ReactNode;
}) {
  const tone =
    kind === "error"
      ? "border-codiq-danger-border bg-codiq-danger-soft text-codiq-danger-hover"
      : kind === "success"
        ? "border-codiq-success-border bg-codiq-success-soft text-codiq-success"
        : "border-codiq-border-strong bg-codiq-canvas text-codiq-text-secondary";
  return <div className={`rounded-2xl border px-4 py-3 text-sm leading-6 ${tone}`}>{children}</div>;
}

export function LoadingCard({ text = "جارٍ تحميل الطلبات…" }: { text?: string }) {
  return <LoadingSkeleton label={text} boxed className="shadow-sm" />;
}

export function errorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return "تعذر الاتصال بخدمة الطلبات. حاول مرة أخرى.";
  if (error.code === "ORDER_VERSION_CONFLICT")
    return "تغيّر الطلب من جهاز أو نافذة أخرى. هذه أحدث حالة له.";
  if (error.code === "INVALID_ORDER_TRANSITION")
    return "هذا الانتقال لم يعد متاحاً لحالة الطلب الحالية.";
  if (error.code === "RESOURCE_NOT_FOUND") return "لم نجد هذا الطلب.";
  if (error.code === "STORE_BOUNDARY_DENIED" || error.code === "IDENTITY_BOUNDARY_DENIED")
    return "ليست لديك صلاحية الوصول إلى هذه الطلبات.";
  return error.message;
}

export function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-bold text-codiq-text-secondary">{label}</span>
      {children}
    </label>
  );
}

export function sortOrdersDesc(list: Order[]): Order[] {
  // Dedupe by id first: «بحاجة لإجراء» merges two streams read without a snapshot, so an
  // order moving between the reads can appear in both.
  const unique = Array.from(new Map(list.map((order) => [order.id, order])).values());
  return unique.sort((a, b) =>
    a.createdAt === b.createdAt ? (a.id < b.id ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1
  );
}

// ق-209: the method the shopper picked, named the way the payments screen names it.
export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cod: "الدفع عند الاستلام",
  zaincash: "زين كاش",
  asiahawala: "آسيا حوالة",
  fib: "FIB",
  cash: "نقداً (الكاشير)",
  legacy: "الدفع عند الاستلام",
  market_card: "بطاقة إلكترونيّة (السوق)",
  market_instalments: "أقساط (السوق) — التوصيل نقداً",
  market_partner: "التطبيق الشريك (مدفوع)",
};
