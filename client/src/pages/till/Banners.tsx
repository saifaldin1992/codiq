import { planTitle } from "@shared/plans/plan-name";
import { Link } from "wouter";
import { t } from "@/i18n";
import { num } from "@/lib/locale";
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

/** ق-560: before a sale is begun, and not in the middle of one. Without a network it sells on. */
export function MonthFull({ till: { month, isEmployee, slug } }: { till: TillView }) {
  if (!month) return null;
  return (
    <div
      data-testid={month.closed ? "till-month-closed" : "till-month-reached"}
      className="border-b border-codiq-border bg-codiq-warning-soft px-4 py-2.5 text-center text-sm font-bold text-codiq-warning"
    >
      {t(month.closed ? "till.monthClosed" : "till.monthReached", { limit: num(month.limit) })}{" "}
      {month.next && !isEmployee ? (
        <Link
          href={`/merchant/stores/${slug}/dashboard/settings/subscription`}
          data-testid="till-month-raise"
          className="underline underline-offset-2"
        >
          {t("till.monthRaise", { plan: planTitle(month.next) })}
        </Link>
      ) : null}
    </div>
  );
}
