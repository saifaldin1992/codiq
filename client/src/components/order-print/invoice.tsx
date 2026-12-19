/**
 * MD-2's invoice, shaped by the store's choices (ideas study ج-8): a line under the header, a
 * support phone in place of the account's, the date it was printed, each line's SKU and picture,
 * the customer's note, a QR of the order number, and a closing line. Every choice off prints the
 * invoice exactly as it printed before the customizer existed.
 */
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import type { InvoiceChoice } from "@/lib/invoice-settings";
import { numberFormat as money } from "@/lib/locale";
import {
  Address,
  Header,
  InvoiceTotals,
  Ltr,
  SHEET,
  stamp,
  type InvoiceSheet,
  type PrintOrder,
} from "./documents";

/** `storefront`: the customer's copy (B-21) — its pictures come from the store's public ones. */
type InvoiceProps = { sheet: InvoiceSheet; order: PrintOrder; storefront?: boolean };

export function Invoice({ sheet, order, storefront = false }: InvoiceProps) {
  const choice = sheet.invoice;
  const shown = choice.supportPhone
    ? { ...sheet, store: { ...sheet.store, contactPhone: choice.supportPhone } }
    : sheet;
  return (
    <article className={SHEET} data-testid="invoice">
      <Header sheet={shown} />
      {choice.headerNote ? (
        <p className="mt-2 text-center text-[12px] font-semibold">{choice.headerNote}</p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Address order={order} />
        </div>
        <div className="flex items-start gap-3">
          <div className="text-left text-[11px] font-semibold text-codiq-text-secondary">
            <p>
              {t("invoice.number")} <Ltr>{order.orderNumber}</Ltr>
            </p>
            <p className="mt-0.5">{stamp(order.createdAt)}</p>
            {choice.showIssueDate ? (
              <p className="mt-0.5" data-testid="invoice-issued">
                {t("invoice.issued", { date: stamp(new Date().toISOString()) })}
              </p>
            ) : null}
          </div>
          {choice.showQr ? <OrderQr value={order.orderNumber} /> : null}
        </div>
      </div>
      <InvoiceItems
        storeSlug={sheet.store.slug}
        order={order}
        choice={choice}
        storefront={storefront}
      />
      <InvoiceTotals order={order} />
      {choice.showNote && order.customerNote ? (
        <p className="mt-2 text-[12px] leading-6 text-codiq-text-secondary">
          {t("invoice.customerNote", { note: order.customerNote })}
        </p>
      ) : null}
      {choice.footerNote ? (
        <p className="mt-3 border-t border-dashed border-codiq-border-strong pt-2 text-center text-[12px]">
          {choice.footerNote}
        </p>
      ) : null}
    </article>
  );
}

type ItemsProps = {
  storeSlug: string;
  order: PrintOrder;
  choice: InvoiceChoice;
  storefront: boolean;
};

function InvoiceItems({ storeSlug, order, choice, storefront }: ItemsProps) {
  const slug = encodeURIComponent(storeSlug);
  const products = storefront
    ? `/api/store/${slug}/products`
    : `/api/merchant/stores/${slug}/catalog/products`;
  const picture = (productId?: string | null, imageId?: string | null) =>
    choice.showImages && productId && imageId
      ? `${products}/${productId}/images/${imageId}?v=thumb`
      : null;
  return (
    <table className="mt-3 w-full border-collapse text-[13px]">
      <thead>
        <tr className="border-y border-codiq-border-strong text-[11px] text-codiq-text-secondary">
          <th className="py-1.5 text-start font-semibold">{t("invoice.item")}</th>
          <th className="py-1.5 text-center font-semibold">{t("invoice.quantity")}</th>
          <th className="py-1.5 text-end font-semibold">{t("invoice.price")}</th>
          <th className="py-1.5 text-end font-semibold">{t("invoice.lineTotal")}</th>
        </tr>
      </thead>
      <tbody>
        {order.items.map((item) => {
          const src = picture(item.productId, item.imageId);
          return (
            <tr key={item.id} className="border-b border-codiq-neutral-soft">
              <td className="py-1.5 text-start font-semibold">
                <span className="flex items-center gap-2">
                  {src ? <ItemPicture src={src} /> : null}
                  <span>
                    {item.productName}
                    {item.variantName ? (
                      <span className="text-codiq-text-secondary"> — {item.variantName}</span>
                    ) : null}
                    {choice.showSku && item.sku ? (
                      <span className="block text-[10px] font-normal text-codiq-text-secondary">
                        SKU <Ltr>{item.sku}</Ltr>
                      </span>
                    ) : null}
                  </span>
                </span>
              </td>
              <td className="py-1.5 text-center tabular-nums">{money.format(item.quantity)}</td>
              <td className="py-1.5 text-end tabular-nums">{money.format(item.unitPriceIqd)}</td>
              <td className="py-1.5 text-end font-bold tabular-nums">
                {money.format(item.lineTotalIqd)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The order number as a QR, drawn in the browser (no request leaves it). */
/** Eager: the sheet is printed as soon as it opens. A product taken off sale has no public
 * picture — no broken icon on paper. */
function ItemPicture({ src }: { src: string }) {
  return (
    <img
      loading="eager"
      src={src}
      alt=""
      className="h-9 w-9 shrink-0 rounded-md object-cover"
      onError={(event) => (event.currentTarget.hidden = true)}
    />
  );
}

function OrderQr({ value }: { value: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void import("qrcode")
      .then(({ toDataURL }) => toDataURL(value, { margin: 0, width: 160 }))
      .then((url) => live && setSrc(url))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [value]);
  return src ? (
    <img
      loading="eager"
      src={src}
      alt={t("invoice.qr")}
      data-testid="invoice-qr"
      className="h-16 w-16"
    />
  ) : null;
}
