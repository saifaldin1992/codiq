import { Link } from "wouter";
import { salesPhrase } from "./shared";
import type { TillView } from "./use-till";

/** What the cashier must know before the next sale. */
export function SessionEnded({ till: { queueState } }: { till: TillView }) {
  return (
    queueState.halt === "session" && (
      <div
        data-testid="till-queue-session"
        className="border-b border-codiq-border bg-codiq-warning-soft px-4 py-2.5 text-center text-sm font-bold text-codiq-warning"
      >
        انتهت الجلسة —{" "}
        <Link
          href="/merchant/login"
          data-testid="till-queue-session-login"
          className="underline underline-offset-2"
        >
          سجّل الدخول
        </Link>{" "}
        لمزامنة {salesPhrase(queueState.pending)} محفوظة
      </div>
    )
  );
}

export function SaleNotSaved({ till: { saveFailed } }: { till: TillView }) {
  return (
    saveFailed && (
      <div
        data-testid="till-queue-save-failed-banner"
        className="border-b-2 border-codiq-danger bg-codiq-danger-soft px-4 py-3 text-center text-sm font-bold text-codiq-danger"
      >
        تعذر حفظ البيعة على هذا الجهاز — سجّلها ورقياً. السلة والإجمالي باقيان على الشاشة.
      </div>
    )
  );
}
