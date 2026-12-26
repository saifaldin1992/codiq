import { Banknote, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { heading } from "./look";
import type { OrderView } from "./sums";

const cashHint = (pickup: boolean) => t(pickup ? "pickup.cash" : "pickup.cashCourier");

/** ق-209: the payment methods the merchant switched on. */
export function PaymentCard({ order }: { order: OrderView }) {
  const { methods, method, pickup } = order;
  return (
    <Card as="section" look="lg line" data-testid="payment-method">
      <div className="flex items-center gap-2">
        <Wallet className="h-5 w-5 text-codiq-accent" />
        <h2 className={heading}>طريقة الدفع</h2>
      </div>
      {methods.length <= 1 ? (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-codiq-surface-sunken p-4 text-sm">
          <Banknote className="h-5 w-5 text-codiq-success" />
          <span className="font-bold text-codiq-text">{method.displayName}</span>
          <span className="text-xs text-codiq-text-muted">
            {method.kind === "cod" ? cashHint(pickup) : "تحويل يدوي قبل التسليم."}
          </span>
        </div>
      ) : (
        <PaymentChoice order={order} />
      )}
      <TransferInstructions order={order} />
    </Card>
  );
}

function PaymentChoice({
  order: { methods, paymentMethodCode, pickup, setPaymentMethodCode },
}: {
  order: OrderView;
}) {
  return (
    <fieldset className="mt-4 space-y-3">
      <legend className="sr-only">اختر طريقة الدفع</legend>
      {methods.map((entry) => (
        <label
          key={entry.code}
          className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 transition ${paymentMethodCode === entry.code ? "border-codiq-accent bg-codiq-canvas" : "border-codiq-border hover:border-codiq-border-strong"}`}
        >
          <input
            type="radio"
            name="paymentMethod"
            value={entry.code}
            checked={paymentMethodCode === entry.code}
            onChange={() => setPaymentMethodCode(entry.code)}
            className="h-4 w-4 accent-codiq-accent"
          />
          {entry.kind === "cod" ? (
            <Banknote className="h-5 w-5 text-codiq-success" />
          ) : (
            <Wallet className="h-5 w-5 text-codiq-accent" />
          )}
          <span className="min-w-0">
            <span className="block font-bold text-codiq-text">{entry.displayName}</span>
            <span className="block text-xs text-codiq-text-muted">
              {entry.kind === "cod"
                ? cashHint(pickup)
                : "تحوّل المبلغ قبل التسليم ويؤكد المتجر استلامه."}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function TransferInstructions({ order: { method } }: { order: OrderView }) {
  return method.kind === "manual_transfer" ? (
    <div
      data-testid="transfer-instructions"
      className="mt-4 rounded-2xl bg-codiq-accent-soft p-4 text-sm leading-7 text-codiq-text"
    >
      <p>حوّل المبلغ الإجمالي إلى {method.displayName}:</p>
      {method.walletNumber ? (
        <p className="text-lg font-black tabular-nums" dir="ltr">
          {method.walletNumber}
        </p>
      ) : null}
      {method.holderName ? (
        <p>
          باسم: <span className="font-bold">{method.holderName}</span>
        </p>
      ) : null}
      {method.instructions ? (
        <p className="text-codiq-text-secondary">{method.instructions}</p>
      ) : null}
      <p className="text-xs text-codiq-text-muted">
        يبقى الطلب «بانتظار التحويل» حتى يؤكد المتجر استلام المبلغ.
      </p>
    </div>
  ) : null;
}
