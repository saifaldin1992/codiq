/** ق-566 — the merchant's mail of a new order: always sent, and he has no switch for it. */
import "@/i18n/for-merchant-push"; // first: its words
import { MailCheck } from "lucide-react";
import { t } from "@/i18n";

export function OrderMailLine({ on }: { on: boolean }) {
  return (
    <p
      data-testid="notif-order-mail"
      className="flex items-center gap-2 rounded-2xl bg-codiq-accent-soft px-4 py-3 text-sm font-bold text-codiq-accent-on-soft"
    >
      <MailCheck className="h-4 w-4 shrink-0" />
      {t(on ? "orderMail.always" : "orderMail.stopped")}
    </p>
  );
}
