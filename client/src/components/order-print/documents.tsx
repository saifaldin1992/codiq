import { LOCALE, numberFormat as money } from "@/lib/locale";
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
  unitPriceIqd: number;
  lineTotalIqd: number;
};
type PrintOrder = {
  id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  customerName: string;
  recipientPhone: string;
  shippingGovernorate: string;
  shippingAddressLine1: string;
  shippingAddressLine2: string | null;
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
  store: { slug: string; name: string; businessName: string; contactPhone: string | null };
  orders: PrintOrder[];
  picking: {
    key: string;
    productName: string;
    variantName: string | null;
    sku: string | null;
    quantity: number;
  }[];
  totals: { orders: number; units: number; collectIqd: number };
};


const stamp = (value: string) =>
  new Intl.DateTimeFormat(LOCALE, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
/** أرقام الهواتف تُقرأ يساراً-يميناً حتى داخل صفحة عربية. */
const Ltr = ({ children }: { children: React.ReactNode }) => (
  <span dir="ltr" className="inline-block tabular-nums">
    {children}
  </span>
);


const SHEET =
  "break-inside-avoid border border-codiq-border-strong rounded-2xl p-4 print:rounded-none print:border-black/40 print:break-after-page print:last:break-after-auto";

function Header({ sheet }: { sheet: Sheet }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-codiq-border-strong pb-2.5">
      <div>
        <p className="text-base font-black">{sheet.store.name}</p>
        <p className="text-[11px] text-codiq-text-secondary">{sheet.store.businessName}</p>
      </div>
      {sheet.store.contactPhone ? (
        <p className="text-[11px] font-semibold text-codiq-text-secondary">
          للاستفسار: <Ltr>{sheet.store.contactPhone}</Ltr>
        </p>
      ) : null}
    </div>
  );
}

function Address({ order }: { order: PrintOrder }) {
  return (
    <>
      <p className="text-lg font-black">{order.customerName}</p>
      <p className="mt-0.5 text-base font-bold">
        <Ltr>{order.recipientPhone}</Ltr>
      </p>
      <p className="mt-1 text-sm font-semibold leading-6">
        {order.shippingGovernorate} — {order.shippingAddressLine1}
        {order.shippingAddressLine2 ? ` — ${order.shippingAddressLine2}` : ""}
      </p>
    </>
  );
}

export function Label({ sheet, order }: { sheet: Sheet; order: PrintOrder }) {
  return (
    <article className={SHEET}>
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
        <p className="text-2xl font-black tabular-nums">{money.format(order.codIqd)} د.ع</p>
      </div>
      {order.customerNote ? (
        <p className="mt-2.5 rounded-xl border border-dashed border-codiq-text/50 px-3 py-2 text-[13px] font-semibold leading-6">
          ملاحظة الزبون: {order.customerNote}
        </p>
      ) : null}
      <p className="mt-2 text-[11px] text-codiq-text-secondary">
        {order.items.reduce((count, item) => count + item.quantity, 0)} قطعة ·{" "}
        {stamp(order.createdAt)}
      </p>
    </article>
  );
}

export function Invoice({ sheet, order }: { sheet: Sheet; order: PrintOrder }) {
  return (
    <article className={SHEET}>
      <Header sheet={sheet} />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Address order={order} />
        </div>
        <div className="text-left text-[11px] font-semibold text-codiq-text-secondary">
          <p>
            فاتورة رقم <Ltr>{order.orderNumber}</Ltr>
          </p>
          <p className="mt-0.5">{stamp(order.createdAt)}</p>
        </div>
      </div>
      <InvoiceItems order={order} />
      <InvoiceTotals order={order} />
      {order.customerNote ? (
        <p className="mt-2 text-[12px] leading-6 text-codiq-text-secondary">
          ملاحظة الزبون: {order.customerNote}
        </p>
      ) : null}
    </article>
  );
}

function InvoiceItems({ order }: { order: PrintOrder }) {
  return (
    <table className="mt-3 w-full border-collapse text-[13px]">
      <thead>
        <tr className="border-y border-codiq-border-strong text-[11px] text-codiq-text-secondary">
          <th className="py-1.5 text-start font-semibold">الصنف</th>
          <th className="py-1.5 text-center font-semibold">الكمية</th>
          <th className="py-1.5 text-end font-semibold">السعر</th>
          <th className="py-1.5 text-end font-semibold">المجموع</th>
        </tr>
      </thead>
      <tbody>
        {order.items.map((item) => (
          <tr key={item.id} className="border-b border-codiq-neutral-soft">
            <td className="py-1.5 text-start font-semibold">
              {item.productName}
              {item.variantName ? (
                <span className="text-codiq-text-secondary"> — {item.variantName}</span>
              ) : null}
            </td>
            <td className="py-1.5 text-center tabular-nums">{money.format(item.quantity)}</td>
            <td className="py-1.5 text-end tabular-nums">{money.format(item.unitPriceIqd)}</td>
            <td className="py-1.5 text-end font-bold tabular-nums">
              {money.format(item.lineTotalIqd)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function InvoiceTotals({ order }: { order: PrintOrder }) {
  const points = order.loyaltyPointsSpent ? ` (${order.loyaltyPointsSpent} نقطة)` : "";
  return (
    <dl className="mt-2.5 ms-auto w-full max-w-[280px] space-y-1 text-[13px]">
      <Row label="المجموع" value={`${money.format(order.subtotalIqd)} د.ع`} />
      <Row label="التوصيل" value={`${money.format(order.deliveryFeeIqd)} د.ع`} />
      {order.discountIqd > 0 ? (
        <Row
          label={`الخصم${order.couponCode ? ` (${order.couponCode})` : ""}`}
          value={`− ${money.format(order.discountIqd)} د.ع`}
        />
      ) : null}
      {order.loyaltyDiscountIqd > 0 ? (
        <Row
          label={`خصم النقاط${points}`}
          value={`− ${money.format(order.loyaltyDiscountIqd)} د.ع`}
        />
      ) : null}
      {order.platformDiscountIqd ? (
        <Row
          label="كوبون السوق (تتحمّله المنصّة)"
          value={`− ${money.format(order.platformDiscountIqd)} د.ع`}
        />
      ) : null}
      <div className="flex items-baseline justify-between border-t border-codiq-text pt-1.5">
        <dt className="text-sm font-black">الإجمالي</dt>
        <dd className="text-base font-black tabular-nums">{money.format(order.totalIqd)} د.ع</dd>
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
    <article className={SHEET}>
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
            <th className="py-1.5 text-start font-semibold">SKU</th>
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
                {line.productName}
                {line.variantName ? (
                  <span className="text-codiq-text-secondary"> — {line.variantName}</span>
                ) : null}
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
        <span className="tabular-nums">{money.format(sheet.totals.collectIqd)} د.ع</span>
      </p>
    </article>
  );
}
