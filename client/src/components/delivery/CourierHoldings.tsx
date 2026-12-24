/** ق-408, ق-413 — the cash each company holds for the merchant now, whenever the order was. */
import { HandCoins } from "lucide-react";
import { RefreshButton } from "@/components/RefreshButton";
import { Card } from "@/components/ui/card";
import { cashText as say } from "@/lib/delivery-cash";
import { dayFormat, iqd } from "@/lib/locale";
import type { CourierHolding } from "./types";

export function CourierHoldings({
  rows,
  totalIqd,
  onRefresh,
}: {
  rows: CourierHolding[];
  totalIqd: number;
  onRefresh: () => void;
}) {
  return (
    <Card look="lg soft" data-testid="courier-holdings">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-codiq-text-secondary">
          <HandCoins className="h-4 w-4 text-codiq-accent" />
          {say("heldTotal")}
        </h2>
        <RefreshButton iconOnly onClick={onRefresh} />
      </div>
      <p
        className="mt-1 font-display text-2xl font-extrabold tabular-nums text-codiq-text"
        data-testid="held-total"
      >
        {iqd(totalIqd)}
      </p>
      <p className="mt-1 text-xs leading-5 text-codiq-text-muted">
        {say(rows.length ? "intro" : "heldNone")}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {rows.map((row) => (
          <div
            key={row.courierName ?? ""}
            className="min-w-0 rounded-2xl bg-codiq-surface-sunken px-4 py-3"
          >
            <p className="text-xs font-bold text-codiq-text-secondary">
              {row.courierName ?? say("noCourier")}
            </p>
            <p className="mt-1 text-base font-bold tabular-nums sm:text-lg text-codiq-text">
              {iqd(row.heldIqd)}
            </p>
            <p className="text-[11px] text-codiq-text-muted">
              {say("since", { date: dayFormat.format(new Date(row.since)) })}
            </p>
          </div>
        ))}
      </div>
    </Card>
  );
}
