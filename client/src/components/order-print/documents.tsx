import { useEffect, type CSSProperties } from "react";
import { storePalette, type StoreFont } from "@shared/storefront/theme";
import { t } from "@/i18n";
import { fontStack, loadStoreFont } from "@/lib/store-theme";
import { cn } from "@/lib/utils";
import type { InvoiceChoice } from "@/lib/invoice-settings";
import { lineName } from "@/lib/line-name";
import { iqd, LOCALE, numberFormat as money } from "@/lib/locale";
import { governorateLabel } from "@shared/geo/governorates";
/**
 * The three papers the order print sheet prints (MD-2): the shipping label, the invoice and
 * the picking list, and the order shape they read. Split from OrderPrintSheet, which keeps the
 * window around them.
 */
type Item = {
  id: string;
  productName: string;
  variantName: string | null;
  sku: string | null;
  quantity: number;
  /** ج-8: the product's first picture, sent only when the invoice shows pictures. */
  productId?: string | null;
  imageId?: string | null;
  unitPriceIqd: number;
  lineTotalIqd: number; addons?: { name: string }[];
};
export type PrintOrder = {
  fulfilment?: string;
  id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  customerName: string;
  recipientPhone: string; secondPhone?: string | null;
  shippingGovernorate: string;
  shippingAddressLine1: string | null;
  shippingAddressLine2: string | null;
  shippingLandmark?: string | null;
  subtotalIqd: number;
  deliveryFeeIqd: number;
  discountIqd: number;
  totalIqd: number;
  codIqd: number;
  loyaltyPointsSpent: number;
  loyaltyDiscountIqd: number;
  platformDiscountIqd?: number;
  couponCode: string | null;
  customerNote: string | null;
  paymentStatus: string;
  items: Item[];
};
export type Sheet = {
  store: {
    slug: string;
    name: string;
    businessName: string;
    contactPhone: string | null;
    /** ق-509: what the merchant chose in «هوية متجري». */
    logoUrl?: string | null;
    theme?: { accent?: string; font?: StoreFont };
  };
  orders: PrintOrder[];
  picking: {
    key: string;
    productName: string;
    variantName: string | null;
    sku: string | null;
    quantity: number;
  }[];
  totals: { orders: number; units: number; collectIqd: number };
  invoice: InvoiceChoice;
};

export const stamp = (value: string) =>
  new Intl.DateTimeFormat(LOCALE, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
/** أرقام الهواتف تُقرأ يساراً-يميناً حتى داخل صفحة عربية. */
export const Ltr = ({ children }: { children: React.ReactNode }) => (
  <span dir="ltr" className="inline-block tabular-nums">
    {children}
  </span>
);

/** `store-colours`: the paper is the store's, and keeps the stores' colours (ق-482). */
export const SHEET =
  "store-colours text-codiq-text break-inside-avoid border border-codiq-border-strong rounded-2xl p-4 print:rounded-none print:border-black/40 print:break-after-page print:last:break-after-auto";

/** B-21: what one invoice needs from the sheet — the customer's copy carries only this. */
export type InvoiceSheet = Pick<Sheet, "store" | "invoice">;

/** The store's colour and font on its paper, always by day: paper is white. */
export function usePaperLook({ theme }: Sheet["store"]): CSSProperties {
  const { accent, font } = theme ?? {};
  useEffect(() => {
    if (font) loadStoreFont(font);
  }, [font]);
  return {
    ...(accent ? storePalette(accent)?.day : {}),
    ...(font ? { fontFamily: fontStack(font) } : {}),
  };
}

/** The logo and the name, over a line of the store's colour when it has one. */
export function Header({ sheet }: { sheet: Pick<Sheet, "store"> }) {
  const { logoUrl, theme } = sheet.store;
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3 border-b pb-2.5",
        theme?.accent ? "border-codiq-accent" : "border-codiq-border-strong"
      )}
    >
      <div className="flex items-center gap-2.5">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt=""
            loading="eager"
            data-testid="paper-logo"
            className="h-12 w-12 rounded-lg object-contain"
            onError={(event) => (event.currentTarget.hidden = true)}
          />
        ) : null}
        <div>
          <p className={cn("text-base font-black", theme?.accent && "text-codiq-accent")}>
            {sheet.store.name}
          </p>
          <p className="text-[11px] text-codiq-text-secondary">{sheet.store.businessName}</p>
        </div>
      </div>
      {sheet.store.contactPhone ? (
        <p className="text-[11px] font-semibold text-codiq-text-secondary">
          للاستفسار: <Ltr>{sheet.store.contactPhone}</Ltr>
        </p>
      ) : null}
    </div>
  );
}

/** Where it goes, in one line; a pick-up (ق-525) and an all-digital order go nowhere. */
function placeOf({ fulfilment, shippingGovernorate, ...order }: PrintOrder) {
  if (fulfilment === "pickup") return t("invoice.pickup");
  const governorate = shippingGovernorate && governorateLabel(shippingGovernorate);
  return [governorate, order.shippingAddressLine1, order.shippingAddressLine2]
    .filter(Boolean)
    .join(" — ");
}

export function Address({ order }: { order: PrintOrder }) {
  return (
    <>
      <p className="text-lg font-black">{order.customerName}</p>
      <p className="mt-0.5 text-base font-bold">
        <Ltr>{[order.recipientPhone, order.secondPhone].filter(Boolean).join(" / ")}</Ltr>
      </p>
      <p className="mt-1 text-sm font-semibold leading-6" data-testid="print-place">
        {placeOf(order)}
      </p>
      {order.shippingLandmark ? (
        <p className="text-sm font-bold leading-6" data-testid="print-landmark">
          {t("invoice.landmark", { place: order.shippingLandmark })}
        </p>
      ) : null}
    </>
  );
}

export function Label({ sheet, order }: { sheet: Sheet; order: PrintOrder }) {
  const pieces = order.items.reduce((count, item) => count + item.quantity, 0);
  return (
    <article className={SHEET} style={usePaperLook(sheet.store)}>
      <Header sheet={sheet} />
      <div className="mt-3 flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <Address order={order} />
        </div>
        <div className="shrink-0 text-left">
          <p className="text-[11px] font-semibold text-codiq-text-secondary">رقم الطلب</p>
          <p className="text-xl font-black">
            <Ltr>{order.orderNumber}</Ltr>
          </p>
        </div>
      </div>
      <div className="mt-3 rounded-xl border-2 border-codiq-text px-3.5 py-2.5">
        <p className="text-[11px] font-bold">المبلغ المطلوب تحصيله (الدفع عند الاستلام)</p>
        <p className="text-2xl font-black tabular-nums">{iqd(order.codIqd)}</p>
      </div>
      {order.customerNote ? (
        <p className="mt-2.5 rounded-xl border border-dashed border-codiq-text/50 px-3 py-2 text-[13px] font-semibold leading-6">
          ملاحظة الزبون: {order.customerNote}
        </p>
      ) : null}
      <LabelItems items={order.items} />
      <p className="mt-2 text-[11px] text-codiq-text-secondary">
        عدد القطع: {money.format(pieces)} · {stamp(order.createdAt)}
      </p>
    </article>
  );
}

/** ق-471: what is in the parcel, each line with its colour and size. */
function LabelItems({ items }: { items: Item[] }) {
  return (
    <ul
      className="mt-2.5 space-y-0.5 text-[13px] font-semibold leading-6"
      data-testid="label-items"
    >
      {items.map((item) => (
        <li key={item.id}>
          {money.format(item.quantity)} ×{" "}
          {lineName(item.productName, item.variantName, item.addons)}
        </li>
      ))}
    </ul>
  );
}

export function InvoiceTotals({ order }: { order: PrintOrder }) {
  const points = order.loyaltyPointsSpent ? ` (${order.loyaltyPointsSpent} نقطة)` : "";
  return (
    <dl className="mt-2.5 ms-auto w-full max-w-[280px] space-y-1 text-[13px]">
      <Row label="المجموع" value={iqd(order.subtotalIqd)} />
      <Row
        label={order.fulfilment === "pickup" ? t("invoice.pickup") : "التوصيل"}
        value={iqd(order.deliveryFeeIqd)}
      />
      {order.discountIqd > 0 ? (
        <Row
          label={`الخصم${order.couponCode ? ` (${order.couponCode})` : ""}`}
          value={`− ${iqd(order.discountIqd)}`}
        />
      ) : null}
      {order.loyaltyDiscountIqd > 0 ? (
        <Row label={`خصم النقاط${points}`} value={`− ${iqd(order.loyaltyDiscountIqd)}`} />
      ) : null}
      {order.platformDiscountIqd ? (
        <Row
          label="كوبون السوق (تتحمّله المنصّة)"
          value={`− ${iqd(order.platformDiscountIqd)}`}
        />
      ) : null}
      <div className="flex items-baseline justify-between border-t border-codiq-text pt-1.5">
        <dt className="text-sm font-black">الإجمالي</dt>
        <dd className="text-base font-black tabular-nums">{iqd(order.totalIqd)}</dd>
      </div>
    </dl>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <dt className="text-codiq-text-secondary">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

export function PickingList({ sheet }: { sheet: Sheet }) {
  return (
    <article className={SHEET} style={usePaperLook(sheet.store)}>
      <Header sheet={sheet} />
      <p className="mt-3 text-sm font-black">
        قائمة تجهيز — {money.format(sheet.totals.orders)} طلب ·{" "}
        {money.format(sheet.totals.units)} قطعة
      </p>
      <p className="text-[11px] text-codiq-text-secondary">
        مجمّعة عبر الطلبات المحددة: كل صنف مرة واحدة بمجموع كميته.
      </p>
      <table className="mt-2.5 w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-y border-codiq-border-strong text-[11px] text-codiq-text-secondary">
            <th className="w-10 py-1.5 text-center font-semibold">✓</th>
            <th className="py-1.5 text-start font-semibold">الصنف</th>
            <th className="py-1.5 text-start font-semibold">{t("invoice.code")}</th>
            <th className="py-1.5 text-end font-semibold">الكمية</th>
          </tr>
        </thead>
        <tbody>
          {sheet.picking.map((line) => (
            <tr key={line.key} className="border-b border-codiq-neutral-soft">
              {/* مربع فارغ يُعلَّم بالقلم: الورقة أداة عمل لا تقرير. */}
              <td className="py-2 text-center">
                <span className="inline-block h-4 w-4 border border-codiq-text" />
              </td>
              <td className="py-2 text-start font-semibold">
                {lineName(line.productName, line.variantName)}
              </td>
              <td className="py-2 text-start text-[11px] text-codiq-text-secondary">
                {line.sku ? <Ltr>{line.sku}</Ltr> : "—"}
              </td>
              <td className="py-2 text-end text-base font-black tabular-nums">
                {money.format(line.quantity)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2.5 text-[12px] font-semibold">
        إجمالي التحصيل المتوقع:{" "}
        <span className="tabular-nums">{iqd(sheet.totals.collectIqd)}</span>
      </p>
    </article>
  );
}
