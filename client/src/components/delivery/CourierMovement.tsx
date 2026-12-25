/**
 * ق-246 — the parcels handed over in the chosen days: per courier, what went out, what came back
 * delivered or returned, and the cash. The days choose this table and the manifest (the CSV a
 * courier's own system reads), and nothing else on the screen (ق-413). A company is a row of the
 * table, and on a phone, where eight columns have no room, a card (ق-457).
 */
import { FileDown } from "lucide-react";
import { CourierName, type CourierRow } from "@/components/delivery-courier";
import { PickBothDays } from "@/components/home/DateRangeForm";
import { DateField } from "@/components/ui/date-field";
import { buttonLook } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cashText as say } from "@/lib/delivery-cash";
import { iqd, numberFormat } from "@/lib/locale";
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
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {(["from", "to"] as const).map((edge) => (
        <label className="block" key={edge}>
          <span className="mb-1.5 block text-xs font-bold text-codiq-text-muted">{say(edge)}</span>
          <DateField
            type="date"
            value={props.filter[edge]}
            onChange={(event) => props.onFilter({ ...props.filter, [edge]: event.target.value })}
          />
        </label>
      ))}
    </div>
  );
}

/** What is said of a company's parcels, in the order of the columns. */
const cellsOf = (row: CourierRow) =>
  [
    ["colOut", numberFormat.format(row.handedOver)],
    ["colArrived", numberFormat.format(row.delivered)],
    ["colReturned", numberFormat.format(row.returned)],
    ["colInTransit", numberFormat.format(row.inTransit)],
    ["colCollected", iqd(row.collectedIqd)],
    ["colReceived", iqd(row.receivedIqd)],
    ["colDifference", iqd(row.outstandingIqd)],
  ] as const;
const owing = (row: CourierRow, column: string) =>
  column === "colDifference" && row.outstandingIqd > 0 ? "font-bold text-codiq-danger" : "";

function CourierCards({ rows }: { rows: CourierRow[] }) {
  return (
    <ul className="space-y-3 sm:hidden">
      {rows.map((row) => (
        <li
          key={row.courierName}
          data-testid="courier-card"
          className="rounded-2xl bg-codiq-surface-sunken px-4 py-3 text-sm"
        >
          <p className="font-bold text-codiq-text">
            <CourierName row={row} />
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-x-5 gap-y-1.5">
            {cellsOf(row).map(([column, value]) => (
              <div key={column} className="flex flex-wrap items-baseline justify-between gap-x-2">
                <dt className="text-xs text-codiq-text-muted">{say(column)}</dt>
                <dd className={`tabular-nums ${owing(row, column)}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}

function CourierTable({ rows }: { rows: CourierRow[] }) {
  return (
    <table className="w-full text-sm max-sm:hidden" data-testid="courier-table">
      <thead>
        <tr className="text-right text-xs font-bold text-codiq-text-muted">
          {COLUMNS.map((column) => (
            <th key={column} className="py-2 pl-3">
              {say(column)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.courierName} className="border-t border-codiq-border">
            <td className="py-2 pl-3 font-semibold text-codiq-text">
              <CourierName row={row} />
            </td>
            {cellsOf(row).map(([column, value]) => (
              <td key={column} className={`pl-3 tabular-nums ${owing(row, column)}`}>
                {value}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CourierMovement(props: {
  report: DeliveryReport;
  filter: MovementFilter;
  /** null while a day is missing: the table waits for it too. */
  manifestHref: string | null;
  onFilter: (next: MovementFilter) => void;
}) {
  return (
    <Card look="lg soft" data-testid="courier-movement">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-codiq-text-secondary">{say("movement")}</h3>
          <p className="mt-1 text-xs text-codiq-text-muted">{say("movementHint")}</p>
        </div>
        {props.manifestHref ? (
          <a
            href={props.manifestHref}
            className={buttonLook({ variant: "outline", size: "sm" })}
            data-testid="manifest-download"
          >
            <FileDown className="h-4 w-4" />
            {say("manifest")}
          </a>
        ) : null}
      </div>
      <Days filter={props.filter} onFilter={props.onFilter} />
      {props.manifestHref ? <Moved report={props.report} /> : <PickBothDays />}
    </Card>
  );
}

function Moved({ report: { totals, couriers: rows } }: { report: DeliveryReport }) {
  const tiles = [
    ["out", numberFormat.format(totals.handedOver)],
    ["arrived", numberFormat.format(totals.delivered)],
    ["collected", iqd(totals.collectedIqd)],
  ] as const;
  return (
    <>
      <div className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map(([key, value]) => (
          <div key={key} className="rounded-2xl bg-codiq-surface-sunken px-4 py-3">
            <p className="text-xs font-bold text-codiq-text-muted">{say(key)}</p>
            <p className="mt-1 text-base font-bold tabular-nums text-codiq-text sm:text-lg">
              {value}
            </p>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto">
        {rows.length ? (
          <>
            <CourierCards rows={rows} />
            <CourierTable rows={rows} />
          </>
        ) : (
          <p className="text-sm text-codiq-text-muted">{say("movementNone")}</p>
        )}
      </div>
    </>
  );
}
