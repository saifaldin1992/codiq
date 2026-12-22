/** ق-408 — «شكد عند كل شركة»: the cash each courier holds for the merchant now, whenever sent. */
import { HandCoins } from "lucide-react";
import { Card } from "@/components/ui/card";
import { accountText as say, iqd } from "@/lib/account";
import { dayFormat } from "@/lib/locale";

export type CourierHolding = { courierName: string; heldIqd: number; since: string };

export function CourierHoldings({ rows }: { rows: CourierHolding[] }) {
  return (
    <Card look="lg soft" data-testid="courier-holdings">
      <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-codiq-text-secondary">
        <HandCoins className="h-4 w-4 text-codiq-accent" />
        {say("holdings")}
      </h3>
      {rows.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">{say("holdingsNone")}</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        {rows.map((row) => (
          <div key={row.courierName} className="rounded-2xl bg-codiq-surface-sunken px-4 py-3">
            <p className="text-xs font-bold text-codiq-text-secondary">{row.courierName}</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-codiq-text">
              {iqd(row.heldIqd)}
            </p>
            <p className="text-[11px] text-codiq-text-muted">
              {say("holdingsSince", { date: dayFormat.format(new Date(row.since)) })}
            </p>
          </div>
        ))}
      </div>
    </Card>
  );
}
