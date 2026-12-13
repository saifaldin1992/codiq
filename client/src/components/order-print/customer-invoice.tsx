/**
 * Ideas study ج-8 / B-21 — the customer's invoice, from their order page: the store's own
 * invoice (its header, its customizer choices), shown on screen and printed or saved as a PDF
 * by the browser's own print dialog — the same no-PDF-library decision as the merchant's print.
 *
 * Printing it prints the invoice alone, not the store page behind it (`usePrintOnly`). A
 * cancelled or rejected order has no invoice, so it has no button either.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CircleAlert, FileText, LoaderCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useModal } from "@/hooks/useFocusTrap";
import { t } from "@/i18n";
import type { InvoiceSheet, PrintOrder } from "./documents";
import { Invoice } from "./invoice";
import { usePrintOnly } from "./print-only";

const NOT_INVOICED = new Set(["cancelled", "rejected"]);

type CustomerInvoiceAnswer = InvoiceSheet & { order: PrintOrder };

export function CustomerInvoiceButton({
  storeSlug,
  order,
}: {
  storeSlug: string;
  order: { id: string; status: string };
}) {
  const [open, setOpen] = useState(false);
  if (NOT_INVOICED.has(order.status)) return null;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        data-testid="customer-invoice-open"
        className="rounded-xl"
        onClick={() => setOpen(true)}
      >
        <FileText className="ml-2 h-4 w-4" />
        {t("invoice.customer.open")}
      </Button>
      {open ? (
        <CustomerInvoiceSheet
          storeSlug={storeSlug}
          orderId={order.id}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function useCustomerInvoice(storeSlug: string, orderId: string) {
  const [answer, setAnswer] = useState<CustomerInvoiceAnswer | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const order = `${encodeURIComponent(storeSlug)}/account/orders/${encodeURIComponent(orderId)}`;
    const url = `/api/store/${order}/invoice`;
    fetch(url, { credentials: "same-origin" })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error(body?.error?.message ?? t("invoice.customer.failed"));
        if (live) setAnswer(body);
      })
      .catch((error: unknown) => {
        if (live) setFailure(error instanceof Error ? error.message : t("invoice.customer.failed"));
      });
    return () => {
      live = false;
    };
  }, [storeSlug, orderId]);
  return { answer, failure };
}

function CustomerInvoiceSheet({
  storeSlug,
  orderId,
  onClose,
}: {
  storeSlug: string;
  orderId: string;
  onClose: () => void;
}) {
  const modal = useModal(t("invoice"), onClose);
  const { answer, failure } = useCustomerInvoice(storeSlug, orderId);
  usePrintOnly();
  return createPortal(
    <div
      {...modal}
      data-print-root
      data-testid="customer-invoice"
      className="fixed inset-0 z-50 overflow-y-auto bg-codiq-scrim/45 outline-none print:static print:overflow-visible print:bg-codiq-surface"
    >
      <div className="mx-auto my-6 max-w-[820px] rounded-3xl bg-codiq-surface p-5 shadow-xl print:my-0 print:max-w-none print:rounded-none print:p-0 print:shadow-none">
        <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
          <p className="text-sm font-bold text-codiq-accent-strong">{t("invoice")}</p>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={onClose} className="rounded-xl">
              {t("invoice.customer.close")}
            </Button>
            <Button
              size="sm"
              data-testid="customer-invoice-print"
              onClick={() => window.print()}
              disabled={!answer}
              className="rounded-xl"
            >
              <Printer className="ml-1 h-4 w-4" /> {t("invoice.customer.print")}
            </Button>
          </div>
        </div>
        {failure ? (
          <p
            role="alert"
            className="flex items-center gap-2 rounded-2xl bg-codiq-danger-soft px-4 py-3 text-sm font-semibold text-codiq-danger"
          >
            <CircleAlert className="h-4 w-4" /> {failure}
          </p>
        ) : null}
        {!answer && !failure ? (
          <p className="text-sm text-codiq-text-muted">
            <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" />
            {t("invoice.customer.loading")}
          </p>
        ) : null}
        {answer ? (
          <div className="text-codiq-text">
            <Invoice sheet={answer} order={answer.order} storefront />
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
