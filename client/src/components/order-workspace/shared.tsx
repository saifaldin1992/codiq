/**
 * The orders workspace — shared. Split verbatim from OrderWorkspace.tsx (review batch 7, ت-٢);
 * OrderWorkspace.tsx re-exports what it always exported.
 */
import { LoaderCircle } from "lucide-react";

export type OrderStatus =
  | "new"
  | "processing"
  | "preparation"
  | "out_for_delivery"
  | "completed"
  | "cancelled"
  | "rejected"
  | "returned";

// `dashboardBase` on the platform scope: the workspace is mounted in TWO shells
// (owner, platform staff). The detail link must stay inside whichever mounted
// it — ق-171 found a click carrying staff into the owner shell.
export type Scope =
  | { kind: "merchant"; storeSlug: string; dashboardBase?: string }
  | { kind: "platform"; dashboardBase?: string };

type OrderEvent = {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  actorKind: string;
  actorId: string | null;
  note: string | null;
  createdAt: string;
};

/** Marketplace M5: `addons` are the paid extras already inside unitPriceIqd, named so the merchant packs them. */
type OrderLine = {
  id: string;
  productId: string | null;
  sku: string | null;
  productName: string;
  quantity: number;
  unitPriceIqd: number;
  lineTotalIqd: number;
  addons?: { name: string; priceIqd: number }[];
};

type PrescriptionStatus = "pending_upload" | "pending_review" | "approved" | "rejected";

export type Order = {
  /** Marketplace M5: delivery | pickup. */
  fulfilment?: string;
  // q-246: the parcel after the shelf. NULL until the merchant records them.
  courierName: string | null;
  trackingNumber: string | null;
  handedOverAt: string | null;
  codCollectedAt: string | null;
  id: string;
  storeId: string;
  orderNumber: string;
  status: OrderStatus;
  customerName: string;
  customerId: string | null;
  customerEmail: string | null;
  recipientPhone: string | null;
  customerNote: string | null;
  shippingGovernorate: string | null;
  shippingAddressLine1: string | null;
  shippingAddressLine2: string | null;
  subtotalIqd: number;
  deliveryFeeIqd: number;
  discountIqd: number;
  couponCode?: string | null;
  prescriptionStatus?: PrescriptionStatus | null;
  // MD-1: internal merchant labels. Present on merchant list rows only — the
  // platform payload and every customer/storefront payload omit them entirely.
  internalTags?: string[];
  totalIqd: number;
  loyaltyPointsSpent: number;
  loyaltyDiscountIqd: number;
  platformDiscountIqd?: number;
  paymentStatus: string;
  paymentMethodCode?: string;
  source: string;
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
 * Per-order failure reasons for the bulk summary. Every code below is one the
 * server can attach to a SINGLE order inside a batch; anything unmapped falls
 * back to the server's own message, so this table is a nicety, not a contract.
 * Request-level refusals (INVALID_BULK_SELECTION, BULK_LIMIT_EXCEEDED,
 * INVALID_ORDER_STATUS, INVALID_ORDER_NOTE, and the guard codes) never reach
 * this table — they fail the whole call and surface through `errorMessage`.
 */
export const bulkFailureLabels: Record<string, string> = {
  INVALID_ORDER_TRANSITION: "الانتقال غير مسموح من حالة الطلب الحالية.",
  ORDER_VERSION_CONFLICT: "تغيّر الطلب في جلسة أخرى — أعِد المحاولة بعد التحديث.",
  INVALID_ORDER_VERSION: "تعذّرت قراءة إصدار الطلب — حدّث القائمة وأعِد المحاولة.",
  PRESCRIPTION_NOT_APPROVED: "بانتظار اعتماد الوصفة الطبية قبل المعالجة.",
  RESOURCE_NOT_FOUND: "الطلب غير موجود ضمن هذا المتجر.",
  INSUFFICIENT_AVAILABLE_STOCK: "المخزون المحجوز لم يعد كافياً لإكمال الطلب.",
  PLAN_LIMIT_EXCEEDED: "حدّ الباقة الحالية لا يسمح بإتمام هذا الإجراء.",
};

/**
 * Menus pass A: a list either presets one status, or the «بحاجة لإجراء»
 * composite (new + processing merged client-side — the API filters one status
 * per request). Chips inside the page set the same filter the nav presets do.
 */
export type StatusFilter = OrderStatus | "" | "action-needed";

export type ListMode = {
  kind: "list";
  title: string;
  status?: OrderStatus;
  preset?: "action-needed";
};

export type DetailMode = { kind: "detail"; orderId: string; backPath: string };

export type Mode = ListMode | DetailMode;

export const ACTION_NEEDED_STATUSES: readonly OrderStatus[] = ["new", "processing"];

export const statuses: Record<OrderStatus, { label: string; className: string }> = {
  new: { label: "جديدة", className: "bg-[var(--codiq-accent-soft)] text-[#1B64C4]" },
  processing: { label: "قيد المعالجة", className: "bg-[var(--codiq-warning-soft)] text-[#A76B13]" },
  preparation: { label: "قيد التجهيز", className: "bg-[var(--codiq-accent-soft)] text-[#6955B7]" },
  out_for_delivery: { label: "قيد التوصيل", className: "bg-[#EAF8F9] text-[#237C85]" },
  completed: {
    label: "مكتملة",
    className: "bg-[var(--codiq-success-soft)] text-[var(--codiq-success)]",
  },
  cancelled: { label: "ملغاة", className: "bg-[var(--codiq-danger-soft)] text-[#B44B40]" },
  rejected: { label: "مرفوضة", className: "bg-[var(--codiq-danger-soft)] text-[#B52D46]" },
  returned: { label: "مرتجعة", className: "bg-[var(--codiq-danger-soft)] text-[#825541]" },
};

// Mirrors the `transitions` table in phase1-backend/src/services/order-lifecycle.service.ts.
export const transitions: Record<OrderStatus, OrderStatus[]> = {
  new: ["processing", "cancelled", "rejected"],
  processing: ["preparation", "cancelled"],
  preparation: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["completed", "returned"],
  completed: ["returned"],
  cancelled: [],
  rejected: [],
  returned: [],
};

/**
 * A terminal status is one with NO outgoing edge — DERIVED from the table above
 * rather than hand-listed, so it follows the state machine instead of drifting
 * from it. Moving a batch into one of these cannot be undone from the UI, so the
 * bulk bar demands an explicit confirmation for exactly these targets and for no
 * others: the everyday «قيد المعالجة» / «قيد التجهيز» batch stays one click.
 * `md1.integration.mjs` asserts this derived set against the server's own.
 */
export const TERMINAL_STATUSES: OrderStatus[] = (Object.keys(transitions) as OrderStatus[]).filter(
  (status) => transitions[status].length === 0
);

const money = new Intl.NumberFormat("ar-IQ");

const dateTime = new Intl.DateTimeFormat("ar-IQ", { dateStyle: "medium", timeStyle: "short" });

// Phase 20B-1: prescription review states on the merchant order detail.
export const prescriptionBadges: Record<PrescriptionStatus, { label: string; className: string }> =
  {
    pending_upload: {
      label: "بانتظار رفع الوصفة",
      className: "bg-[var(--codiq-warning-soft)] text-[#A76B13]",
    },
    pending_review: {
      label: "وصفة قيد المراجعة",
      className: "bg-[var(--codiq-accent-soft)] text-[var(--codiq-accent-hover)]",
    },
    approved: {
      label: "وصفة معتمدة",
      className: "bg-[var(--codiq-success-soft)] text-[var(--codiq-success)]",
    },
    rejected: { label: "وصفة مرفوضة", className: "bg-[var(--codiq-danger-soft)] text-[#B52D46]" },
  };

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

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
          : "عميل";
}

export function formatAmount(value: number) {
  return `${money.format(value)} د.ع`;
}

export function formatDate(value: string) {
  return dateTime.format(new Date(value));
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin", ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "REQUEST_FAILED",
      error?.message ?? "تعذر إتمام طلب الأوامر."
    );
  }
  return body as T;
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  const config = statuses[status];
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${config.className}`}
    >
      {config.label}
    </span>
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
      ? "border-[var(--codiq-danger-border)] bg-[var(--codiq-danger-soft)] text-[var(--codiq-danger-hover)]"
      : kind === "success"
        ? "border-[#CCE8D8] bg-[var(--codiq-success-soft)] text-[var(--codiq-success)]"
        : "border-[var(--codiq-border-strong)] bg-[var(--codiq-canvas)] text-[#35577F]";
  return <div className={`rounded-2xl border px-4 py-3 text-sm leading-6 ${tone}`}>{children}</div>;
}

export function LoadingCard({ text = "جارٍ تحميل الطلبات…" }: { text?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-[24px] bg-[var(--codiq-surface)] p-7 text-sm text-[var(--codiq-text-secondary)] shadow-sm">
      <LoaderCircle className="h-5 w-5 animate-spin text-[var(--codiq-accent)]" />
      {text}
    </div>
  );
}

export function errorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return "تعذر الاتصال بخدمة الطلبات. حاول مرة أخرى.";
  if (error.code === "ORDER_VERSION_CONFLICT")
    return "تم تحديث الطلب في جلسة أو نافذة أخرى. أُعيد تحميل أحدث حالة له.";
  if (error.code === "INVALID_ORDER_TRANSITION")
    return "هذا الانتقال لم يعد متاحاً لحالة الطلب الحالية.";
  if (error.code === "RESOURCE_NOT_FOUND") return "الطلب المطلوب غير موجود ضمن نطاق المتجر الحالي.";
  if (error.code === "STORE_BOUNDARY_DENIED" || error.code === "IDENTITY_BOUNDARY_DENIED")
    return "ليست لديك صلاحية الوصول إلى هذه الطلبات.";
  return error.message;
}

export function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-bold text-[#60708A]">{label}</span>
      {children}
    </label>
  );
}

export function sortOrdersDesc(list: Order[]): Order[] {
  // Dedupe by id first: the action-needed view merges two status streams read
  // without a snapshot, so an order transitioning between the reads can appear
  // in both pages.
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
