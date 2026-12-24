import { CircleCheck, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { iqd } from "@/lib/locale";
import { type DoneSale, piecesPhrase, TillDialog, timeFormat } from "./shared";
import type { TillView } from "./use-till";

/** The receipt number, big. */
export function DonePanel({ till }: { till: TillView }) {
  const { done, newSale } = till;
  return (
    done && (
      <TillDialog label="تم تسجيل البيعة" panel="done">
        <CircleCheck className="mx-auto mb-3 h-12 w-12 text-codiq-success" />
        <h2 className="mb-1 text-lg font-bold">تم تسجيل البيعة</h2>
        {/* The screen never claims more than the server confirmed: a queued
                sale gets the chip and its local time, never an order number. */}
        <ReceiptNumber done={done} />

        {done.replayed && (
          <p className="mb-3 rounded-2xl bg-codiq-accent-soft px-4 py-3 text-sm font-semibold text-codiq-accent-on-soft">
            كانت هذه البيعة مسجلة سابقاً — لم تُسجَّل مرتين.
          </p>
        )}

        <Shortfalls done={done} />

        <div className="mb-5 space-y-1.5 rounded-2xl bg-codiq-surface-sunken px-4 py-3 text-sm">
          <div className="flex items-center justify-between text-codiq-text-secondary">
            <span>الإجمالي</span>
            <span className="font-bold tabular-nums">{iqd(done.totalIqd)}</span>
          </div>
          <div className="flex items-center justify-between font-bold text-codiq-success">
            <span>الباقي للزبون</span>
            <span className="tabular-nums">{iqd(done.changeDue)}</span>
          </div>
        </div>

        <Button
          data-testid="till-new-sale"
          autoFocus
          className="w-full py-6 text-base font-bold"
          onClick={newSale}
        >
          بيعة جديدة
        </Button>
      </TillDialog>
    )
  );
}

function ReceiptNumber({ done }: { done: DoneSale }) {
  return done.queuedAt !== null ? (
    <div
      className="mb-4 flex items-center justify-center gap-2"
      data-testid="till-queue-pending-chip"
    >
      <Badge tone="warning" size="lg" className="text-sm">
        بانتظار المزامنة
      </Badge>
      <span className="text-sm font-bold tabular-nums text-codiq-text-muted" dir="ltr">
        {timeFormat.format(done.queuedAt)}
      </span>
    </div>
  ) : (
    <p
      className="mb-4 font-display text-3xl font-extrabold tabular-nums tracking-wide text-codiq-accent-strong"
      dir="ltr"
      data-testid="till-order-number"
    >
      {done.orderNumber}
    </p>
  );
}

function Shortfalls({ done }: { done: DoneSale }) {
  return (
    done.shortfalls.length > 0 && (
      <div
        className="mb-3 rounded-2xl bg-codiq-warning-soft px-4 py-3 text-start text-sm font-semibold text-codiq-warning"
        data-testid="till-shortfalls"
      >
        <p className="mb-1 flex items-center gap-2 font-bold">
          <TriangleAlert className="h-4 w-4 shrink-0" /> بيع فوق المخزون
        </p>
        {done.shortfalls.map((entry) => (
          <p key={entry.variantId} className="leading-6">
            سُجّل عجز {piecesPhrase(entry.shortfallQty)} — {entry.label}
          </p>
        ))}
      </div>
    )
  );
}
