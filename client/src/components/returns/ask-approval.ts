/** ق-479 — approving a return moves goods and money at once, so it is asked first. */
import { askConfirm } from "@/components/ui/confirm-dialog";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";

type Asked = {
  kind: "refund" | "exchange";
  reversalDeadline: string;
  order: { orderNumber: string; totalIqd: number };
};

export function askApproval({ kind, reversalDeadline, order }: Asked) {
  const words = { number: order.orderNumber, amount: iqd(order.totalIqd) };
  if (kind === "exchange")
    return askConfirm(t("returns.ask.exchange", words), {
      detail: t("returns.ask.exchangeDetail"),
      confirmLabel: t("returns.approveExchange"),
    });
  const late = new Date(reversalDeadline).getTime() < Date.now();
  return askConfirm(t("returns.ask.refund", words), {
    detail: t(late ? "returns.ask.refundLate" : "returns.ask.refundDetail"),
    confirmLabel: t("returns.approveRefund"),
    destructive: true,
  });
}
