/**
 * ق-246, ق-413 — the orders whose cash has not reached the merchant, ticked off against the
 * courier's envelope. «رجع للزبون» is offered when everything ticked came back after delivery.
 */
import { useState } from "react";
import { Banknote, LoaderCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { iqd } from "@/lib/account";
import { cashText as say } from "@/lib/delivery-cash";
import { dayFormat, numberFormat } from "@/lib/locale";
import type { CashOutcome, OutstandingRow } from "./types";

function ParcelRow(props: { row: OutstandingRow; checked: boolean; onToggle: () => void }) {
  const { row } = props;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={props.checked}
          onChange={props.onToggle}
          className="h-4 w-4"
        />
        <span className="font-semibold text-codiq-text">{row.orderNumber}</span>
        <span className="text-codiq-text-muted">
          {row.courierName ?? say("noCourier")}
          {row.trackingNumber ? ` · ${row.trackingNumber}` : ""}
        </span>
        {row.returned ? (
          <Badge tone="warning" size="sm">
            {say("returned")}
          </Badge>
        ) : null}
      </label>
      <span className="text-codiq-text-muted">{dayFormat.format(new Date(row.handedOverAt))}</span>
      <span className="font-bold tabular-nums">{iqd(row.codIqd)}</span>
    </li>
  );
}

/** The two marks. Both take what is ticked; the second only what was returned. */
function Marks(props: {
  chosen: OutstandingRow[];
  offerRefund: boolean;
  busy: boolean;
  onMark: (orderIds: string[], outcome: CashOutcome) => void;
}) {
  const { chosen, busy } = props;
  const count = numberFormat.format(chosen.length);
  const mark = (outcome: CashOutcome) =>
    props.onMark(
      chosen.map((row) => row.id),
      outcome
    );
  async function refund() {
    const amount = numberFormat.format(chosen.reduce((sum, row) => sum + row.codIqd, 0));
    const sure = await askConfirm(say("refundedAsk"), {
      detail: say("refundedDetail", { amount }),
      confirmLabel: say("refundedConfirm"),
    });
    if (sure) mark("refunded");
  }
  return (
    <>
      <Button
        type="button"
        size="sm"
        disabled={busy || chosen.length === 0}
        onClick={() => mark("received")}
        data-testid="mark-received"
      >
        {busy ? <LoaderCircle className="ml-1 h-4 w-4 animate-spin" /> : null}
        {say("received", { count })}
      </Button>
      {props.offerRefund ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy || chosen.length === 0 || chosen.some((row) => !row.returned)}
          onClick={() => void refund()}
          data-testid="mark-refunded"
        >
          {say("refunded", { count })}
        </Button>
      ) : null}
    </>
  );
}

/** Mounted afresh for every loaded list, so what is ticked is always on the screen. */
export function OutstandingCash({
  rows,
  total,
  busy,
  onMark,
}: {
  rows: OutstandingRow[];
  total: number;
  busy: boolean;
  onMark: (orderIds: string[], outcome: CashOutcome) => void;
}) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const chosen = rows.filter((row) => ticked.has(row.id));
  const allTicked = rows.length > 0 && chosen.length === rows.length;
  const toggle = (id: string) =>
    setTicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <Card look="lg soft" data-testid="outstanding-cash">
      <h3 className="flex items-center gap-2 text-base font-bold text-codiq-text-secondary">
        <Banknote className="h-4 w-4 text-codiq-accent" />
        {say("list", { count: numberFormat.format(total) })}
      </h3>
      <p className="mt-1 text-xs leading-5 text-codiq-text-muted">
        {say(rows.length ? "listHint" : "listNone")}
      </p>
      {rows.length ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setTicked(new Set(allTicked ? [] : rows.map((row) => row.id)))}
          >
            {say(allTicked ? "selectNone" : "selectAll")}
          </Button>
          <Marks
            chosen={chosen}
            offerRefund={rows.some((row) => row.returned)}
            busy={busy}
            onMark={onMark}
          />
        </div>
      ) : null}
      <ul className="mt-3 divide-y divide-codiq-border">
        {rows.map((row) => (
          <ParcelRow
            key={row.id}
            row={row}
            checked={ticked.has(row.id)}
            onToggle={() => toggle(row.id)}
          />
        ))}
      </ul>
      {total > rows.length ? (
        <p className="mt-2 text-xs text-codiq-text-muted" data-testid="outstanding-truncated">
          {say("truncated", {
            shown: numberFormat.format(rows.length),
            total: numberFormat.format(total),
          })}
        </p>
      ) : null}
    </Card>
  );
}
