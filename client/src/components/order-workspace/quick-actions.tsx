/** ق-471 — what the merchant does first with an order in his hand: call, and print. */
import { useState } from "react";
import { Phone, Printer } from "lucide-react";
import { t } from "@/i18n";
import { OrderPrintSheet, type PrintKind } from "@/components/OrderPrintSheet";
import { Button } from "@/components/ui/button";
import type { Order } from "./shared";

export function QuickActions({ order, storeSlug }: { order: Order; storeSlug: string }) {
  const [printing, setPrinting] = useState<PrintKind | null>(null);
  // A sale at the till, or a pick-up from the shop, goes to no address.
  const place = order.shippingLandmark || order.shippingAddressLine1;
  const travels = Boolean(place) && order.fulfilment !== "pickup";
  const papers: PrintKind[] = travels ? ["label", "invoice"] : ["invoice"];
  return (
    <div
      className="mt-4 grid auto-cols-fr grid-flow-col gap-2 sm:flex"
      data-testid="order-quick-actions"
    >
      {order.recipientPhone ? (
        <Button asChild size="sm" variant="outline" className="h-11 px-3">
          <a
            href={`tel:${order.recipientPhone}`}
            data-testid="order-call"
            aria-label={t("orderPage.call.full")}
          >
            <Phone className="ml-1.5 h-4 w-4" />
            {t("orderPage.call")}
          </a>
        </Button>
      ) : null}
      {papers.map((kind) => (
        <Button
          key={kind}
          type="button"
          size="sm"
          variant="outline"
          className="h-11 px-3"
          data-testid={`order-print-${kind}`}
          aria-label={t(`orderPage.print.${kind as "label" | "invoice"}.full`)}
          onClick={() => setPrinting(kind)}
        >
          <Printer className="ml-1.5 h-4 w-4" />
          {t(kind === "label" ? "orderPage.print.label" : "orderPage.print.invoice")}
        </Button>
      ))}
      {printing ? (
        <OrderPrintSheet
          storeSlug={storeSlug}
          orderIds={[order.id]}
          kind={printing}
          onClose={() => setPrinting(null)}
        />
      ) : null}
    </div>
  );
}
