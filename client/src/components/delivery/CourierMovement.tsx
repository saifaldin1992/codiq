/**
 * ق-246 — the parcels handed over in the chosen days: per courier, what went out, what came back
 * delivered or returned, and the cash. The days choose this table and the manifest (the CSV a
 * courier's own system reads), and nothing else on the screen (ق-413).
 */
import { FileDown } from "lucide-react";
import { CourierName, type CourierRow } from "@/components/delivery-courier";
import { buttonLook } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { iqd } from "@/lib/account";
import { cashText as say } from "@/lib/delivery-cash";
import { numberFormat } from "@/lib/locale";
import type { DeliveryReport } from "./types";

export type MovementFilter = { from: string; to: string; courier: string };

const COLUMNS = [
  "courier",
  "colOut",
  "colArrived",
  "colReturned",
  "colInTransit",
  "colCollected",
  "colReceived",
  "colDifference",
] as const;

function Days(props: { filter: MovementFilter; onFilter: (next: MovementFilter) => void }) {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
      {(["from", "to"] as const).map((edge) => (
        <label className="block" key={edge}>
          <span className="mb-1.5 block text-xs font-bold text-codiq-text-muted">{say(edge)}</span>
          <TextField
            type="date"
            value={props.filter[edge]}
            onChange={(event) => props.onFilter({ ...props.filter, [edge]: event.target.value })}
          />
        </label>
      ))}
    </div>
  );
}

function CourierTable({ rows }: { rows: CourierRow[] }) {
  return (
    <table className="w-full text-sm" data-testid="courier-table">
      <thead>
        <tr className="text-right text-xs font-bold text-codiq-text-muted">
          {COLUMNS.map((column) => (
            <th key={column} className="py-2">
              {say(column)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.courierName} className="border-t border-codiq-border">
            <td className="py-2 font-semibold text-codiq-text">
              <CourierName row={row} />
            </td>
            {[row.handedOver, row.delivered, row.returned, row.inTransit].map((count, index) => (
              <td key={COLUMNS[index + 1]}>{numberFormat.format(count)}</td>
            ))}
            <td>{iqd(row.collectedIqd)}</td>
            <td>{iqd(row.receivedIqd)}</td>
            <td className={row.outstandingIqd > 0 ? "font-bold text-codiq-danger" : ""}>
              {iqd(row.outstandingIqd)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CourierMovement(props: {
  report: DeliveryReport;
  filter: MovementFilter;
  manifestHref: string;
  onFilter: (next: MovementFilter) => void;
}) {
  const { totals, couriers: rows } = props.report;
  const tiles = [
    ["out", numberFormat.format(totals.handedOver)],
    ["arrived", numberFormat.format(totals.delivered)],
    ["collected", iqd(totals.collectedIqd)],
  ] as const;
  return (
    <Card look="lg soft" data-testid="courier-movement">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-codiq-text-secondary">{say("movement")}</h3>
          <p className="mt-1 text-xs text-codiq-text-muted">{say("movementHint")}</p>
        </div>
        <a
          href={props.manifestHref}
          className={buttonLook({ variant: "outline", size: "sm" })}
          data-testid="manifest-download"
        >
          <FileDown className="h-4 w-4" />
          {say("manifest")}
        </a>
      </div>
      <Days filter={props.filter} onFilter={props.onFilter} />
      <div className="my-4 grid gap-3 sm:grid-cols-3">
        {tiles.map(([key, value]) => (
          <div key={key} className="rounded-2xl bg-codiq-surface-sunken px-4 py-3">
            <p className="text-xs font-bold text-codiq-text-muted">{say(key)}</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-codiq-text">{value}</p>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto">
        {rows.length ? (
          <CourierTable rows={rows} />
        ) : (
          <p className="text-sm text-codiq-text-muted">{say("movementNone")}</p>
        )}
      </div>
    </Card>
  );
}
