/** ق-408, ق-413 — the cash each company holds for the merchant now, whenever the order was. */
import { HandCoins } from "lucide-react";
import { Card } from "@/components/ui/card";
import { iqd } from "@/lib/account";
import { cashText as say } from "@/lib/delivery-cash";
import { dayFormat } from "@/lib/locale";
import type { CourierHolding } from "./types";

export function CourierHoldings({ rows, totalIqd }: { rows: CourierHolding[]; totalIqd: number }) {
  return (
    <Card look="lg soft" data-testid="courier-holdings">
      <h3 className="flex items-center gap-2 text-base font-bold text-codiq-text-secondary">
        <HandCoins className="h-4 w-4 text-codiq-accent" />
        {say("heldTotal")}
      </h3>
      <p className="mt-1 text-2xl font-black tabular-nums text-codiq-text" data-testid="held-total">
        {iqd(totalIqd)}
      </p>
      {rows.length === 0 ? (
        <p className="mt-1 text-sm text-codiq-text-muted">{say("heldNone")}</p>
      ) : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {rows.map((row) => (
          <div
            key={row.courierName ?? ""}
            className="rounded-2xl bg-codiq-surface-sunken px-4 py-3"
          >
            <p className="text-xs font-bold text-codiq-text-secondary">
              {row.courierName ?? say("noCourier")}
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-codiq-text">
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
