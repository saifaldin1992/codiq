/** ق-409 — one closed period: its dates, what it came to, and the balance before and after it. */
import { FromTo } from "@/components/FromTo";
import { BalanceChain } from "@/components/account/SettleForm";
import { accountText as say, type AccountViewer, type SettledPeriod } from "@/lib/account";
import { baghdadDayOf as dateOnly } from "@/lib/baghdad-time";
import { numberFormat as money } from "@/lib/locale";

export function SettlementRow({ row, viewer }: { row: SettledPeriod; viewer: AccountViewer }) {
  return (
    <div
      data-testid="settlement-row"
      className="space-y-1 rounded-lg bg-codiq-surface px-3 py-2 text-xs text-codiq-text-secondary shadow-sm"
    >
      <p className="flex flex-wrap items-center justify-between gap-2">
        <FromTo from={dateOnly(row.periodFrom)} to={dateOnly(row.periodTo)} />
        <span>
          {say("settledLine", {
            orders: money.format(row.ordersCount),
            commission: money.format(row.commissionIqd),
          })}
          {row.note ? ` · ${row.note}` : ""}
        </span>
      </p>
      <BalanceChain
        opening={row.openingBalanceIqd}
        net={row.netPayoutIqd ?? 0}
        closing={row.closingBalanceIqd}
        viewer={viewer}
      />
      {row.platformDiscountIqd ? (
        <p className="text-codiq-accent" data-testid="settlement-platform-coupons">
          {say("settledCoupons", { amount: money.format(row.platformDiscountIqd) })}
        </p>
      ) : null}
    </div>
  );
}
