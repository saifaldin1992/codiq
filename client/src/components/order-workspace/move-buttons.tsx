/**
 * The moves an order may make from where it is. ق-471: one that ends it without a sale —
 * «إلغاء الطلب», «رفض الطلب» — asks first; a return asks for its reason (ق-365).
 * ق-510: so does «مكتملة», with the money it counts as received.
 */
import { LoaderCircle } from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { iqd } from "@/lib/locale";
import { ReturnButton } from "./return-reason";
import { statuses, statusWords, type Order, type OrderStatus } from "./shared";

type Props = {
  order: Order;
  targets: readonly OrderStatus[];
  pending: OrderStatus | null;
  /** Why «قيد المعالجة» waits, when it does (a prescription not approved yet). */
  blockedWords: string | null;
  onMove: (to: OrderStatus, returnReason?: string) => void;
};

const stops = (target: OrderStatus): target is "cancelled" | "rejected" =>
  target === "cancelled" || target === "rejected";

/** ق-491: the question before a move that nothing takes back; null for the others. */
function questionOf(order: Order, target: OrderStatus) {
  const { orderNumber: number, totalIqd } = order;
  if (stops(target))
    return askConfirm(t(`orderPage.${target}.ask`, { number }), {
      confirmLabel: t(`orderPage.${target}`),
      cancelLabel: t("orderPage.stop.keep"),
      detail: t("orderPage.stop.detail"),
      destructive: true,
    });
  if (target !== "completed") return null;
  return askConfirm(t("orderPage.completed.ask", { number }), {
    confirmLabel: t("orderPage.completed"),
    detail: t("orderPage.completed.detail", { amount: iqd(totalIqd) }),
    final: true,
  });
}

export function MoveButtons({ order, targets, pending, blockedWords, onMove }: Props) {
  async function press(target: OrderStatus) {
    if ((await questionOf(order, target)) !== false) onMove(target);
  }
  return (
    <div className="mt-4 flex flex-wrap gap-2" data-testid="order-moves">
      {targets.map((target) => {
        if (target === "returned")
          return (
            <ReturnButton
              key={target}
              from={order.status}
              busy={pending !== null}
              label={statuses[target].label}
              onReturn={(reason) => onMove(target, reason)}
            />
          );
        const blocked = target === "processing" ? blockedWords : null;
        return (
          <Button
            key={target}
            type="button"
            variant={stops(target) ? "destructive-soft" : "default"}
            disabled={pending !== null || blocked !== null}
            title={blocked ?? undefined}
            data-testid={`order-move-${target}`}
            onClick={() => void press(target)}
          >
            {pending === target ? <LoaderCircle className="ml-2 h-4 w-4 animate-spin" /> : null}
            {stops(target)
              ? t(`orderPage.${target}`)
              : t("orderPage.moveTo", { label: statusWords(target, order.fulfilment) })}
          </Button>
        );
      })}
    </div>
  );
}
