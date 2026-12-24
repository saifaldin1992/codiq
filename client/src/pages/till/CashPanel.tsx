import { LoaderCircle, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { iqd } from "@/lib/locale";
import { money, parseIqd, QUICK_NOTES, TillDialog } from "./shared";
import type { TillView } from "./use-till";

/** What the customer handed over, and what goes back to him. */
export function CashPanel({ till }: { till: TillView }) {
  const { payment, done, revoked, total, received } = till;
  const { payError, saveFailed, submitting, closePayment } = till;
  return (
    payment &&
    !done &&
    !revoked && (
      <TillDialog label="تحصيل المبلغ" panel="cash">
        <div className="mb-5 text-center">
          <p className="mb-1 text-xs font-bold text-codiq-text-muted">المطلوب</p>
          <p className="font-display text-4xl font-extrabold tabular-nums text-codiq-accent-strong">
            {money.format(total)} <span className="text-lg">د.ع</span>
          </p>
        </div>

        <Received till={till} />

        <QuickNotes till={till} />

        <Change left={received - total} />

        <Notice tone="danger" className="mt-3" testId="till-pay-error">
          {payError}
        </Notice>

        {saveFailed && <NotKept />}

        <ConfirmSale till={till} />
        <Button
          variant="ghost"
          data-testid="till-close-payment"
          disabled={submitting}
          className="mt-2 w-full text-xs font-bold text-codiq-text-muted"
          onClick={closePayment}
        >
          إغلاق (Esc)
        </Button>
      </TillDialog>
    )
  );
}

function Received({
  till: { payment, setPayment, received, total, submitting, confirmSale },
}: {
  till: TillView;
}) {
  return (
    <>
      <label
        htmlFor="till-received"
        className="mb-1.5 block text-sm font-semibold text-codiq-text-secondary"
      >
        المبلغ المستلم
      </label>
      <Input
        id="till-received"
        data-testid="till-received"
        autoFocus
        inputMode="numeric"
        value={payment?.received ?? ""}
        onChange={(event) => setPayment({ received: event.target.value })}
        onKeyDown={(event) => {
          if (event.key === "Enter" && received >= total && !submitting) {
            event.preventDefault();
            void confirmSale();
          }
        }}
        placeholder="0"
        className="h-14 rounded-2xl text-center font-display text-2xl font-extrabold tabular-nums"
        autoComplete="off"
      />
    </>
  );
}

function QuickNotes({ till: { setPayment, total } }: { till: TillView }) {
  return (
    <div className="mt-3 flex flex-wrap justify-center gap-2">
      <Button
        variant="outline"
        size="sm"
        data-testid="till-quick-exact"
        className="font-bold"
        onClick={() => setPayment({ received: String(total) })}
      >
        مبلغ مضبوط
      </Button>
      {QUICK_NOTES.map((note) => (
        <Button
          key={note}
          variant="outline"
          size="sm"
          data-testid={`till-quick-${note}`}
          className="font-bold tabular-nums"
          onClick={() =>
            setPayment((prev) => ({
              received: String(parseIqd(prev?.received ?? "") + note),
            }))
          }
        >
          +{money.format(note)}
        </Button>
      ))}
    </div>
  );
}

function ConfirmSale({
  till: { submitting, received, total, confirmSale, payError },
}: {
  till: TillView;
}) {
  return (
    <Button
      data-testid="till-confirm"
      disabled={submitting || received < total}
      onClick={() => void confirmSale()}
      className="mt-4 w-full py-6 text-base font-bold"
    >
      {submitting ? (
        <LoaderCircle className="h-4 w-4 animate-spin" />
      ) : payError ? (
        "إعادة المحاولة"
      ) : (
        "تم — سجّل البيعة"
      )}
    </Button>
  );
}

function Change({ left }: { left: number }) {
  return (
    <div
      className={`mt-4 flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold ${left < 0 ? "bg-codiq-warning-soft text-codiq-warning" : "bg-codiq-success-soft text-codiq-success"}`}
    >
      <span>{left < 0 ? "المتبقي على الزبون" : "الباقي للزبون"}</span>
      <span className="tabular-nums">{iqd(Math.abs(left))}</span>
    </div>
  );
}

/** A failed ENQUEUE write is money that dies with a reload: a hard failure, never silent. */
function NotKept() {
  return (
    <p
      data-testid="till-queue-save-failed"
      className="mt-3 flex items-center gap-2 rounded-2xl border-2 border-codiq-danger bg-codiq-danger-soft px-4 py-3 text-sm font-bold leading-6 text-codiq-danger"
    >
      <TriangleAlert className="h-5 w-5 shrink-0" /> تعذر حفظ البيعة على هذا الجهاز — سجّلها ورقياً.
      السلة والإجمالي باقيان على الشاشة.
    </p>
  );
}
