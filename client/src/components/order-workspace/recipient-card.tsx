/** Who receives it, how he pays, and where it goes. */
import { t } from "@/i18n";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { OrderAddress, OrderFact, OrderFactLabel } from "./fact";
import { PAYMENT_METHOD_LABEL, type Order } from "./shared";

const PAYMENT_TONE = {
  awaiting_transfer: "warning",
  awaiting_payment: "warning",
  paid: "success",
  instalments: "success",
  refunded: "neutral",
} as const;

function PaymentBadge({ status }: { status: string }) {
  if (!(status in PAYMENT_TONE)) return null;
  const known = status as keyof typeof PAYMENT_TONE;
  return (
    <Badge
      tone={PAYMENT_TONE[known]}
      size="sm"
      className="mr-2"
      data-testid={known === "awaiting_payment" ? "order-awaiting-payment" : undefined}
    >
      {t(`orderPage.payment.${known}`)}
    </Badge>
  );
}

export function RecipientCard({ order }: { order: Order }) {
  const method = order.paymentMethodCode ?? "";
  return (
    <Card as="section" look="lg soft" data-testid="order-recipient">
      <h3 className="text-base font-bold text-codiq-text">{t("orderPage.recipient")}</h3>
      <div className="mt-4 space-y-3 text-sm">
        <OrderFact label={t("orderPage.recipient.name")}>{order.customerName}</OrderFact>
        {order.recipientPhone ? (
          <OrderFact label={t("orderPage.recipient.phone")}>
            <span dir="ltr">{order.recipientPhone}</span>
          </OrderFact>
        ) : null}
        {order.secondPhone ? (
          <OrderFact label={t("orderPage.recipient.secondPhone")}>
            <a dir="ltr" href={`tel:${order.secondPhone}`} data-testid="order-second-phone">
              {order.secondPhone}
            </a>
          </OrderFact>
        ) : null}
        <OrderAddress order={order} />
        {order.customerNote ? (
          <p data-testid="order-customer-note" className="rounded-2xl bg-codiq-surface p-3.5">
            <OrderFactLabel warning>{t("orderPage.recipient.note")}</OrderFactLabel>
            <span className="mt-1 block whitespace-pre-wrap font-semibold leading-6 text-codiq-warning">
              {order.customerNote}
            </span>
          </p>
        ) : null}
        <p data-testid="order-payment">
          <OrderFactLabel>{t("orderPage.payment")}</OrderFactLabel>
          <span className="mt-1 block font-semibold text-codiq-text">
            {PAYMENT_METHOD_LABEL[method] ?? (method || "—")}
            <PaymentBadge status={order.paymentStatus} />
          </span>
        </p>
        {order.customerEmail ? (
          <OrderFact label={t("orderPage.recipient.email")}>{order.customerEmail}</OrderFact>
        ) : null}
      </div>
    </Card>
  );
}
