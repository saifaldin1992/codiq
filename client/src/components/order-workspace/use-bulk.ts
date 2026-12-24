/**
 * MD-1 — the orders the merchant ticked, and moving them together. Each still goes through the
 * single order's own steps on the server; a target there is no way back from asks first.
 */
import { useMemo, useState } from "react";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { t } from "@/i18n";
import { numberFormat } from "@/lib/locale";
import {
  api,
  basePath,
  BULK_ORDER_LIMIT,
  errorMessage,
  statuses,
  TERMINAL_STATUSES,
} from "./shared";
import type { BulkSummary, Order, OrderStatus, Scope } from "./shared";

type Props = {
  scope: Scope;
  orders: Order[];
  /** The moves were tried: read the list again, or say why they were not. */
  onDone: () => void;
  onFailure: (words: string) => void;
};

function useSelection(orders: Order[]) {
  const [picked, setPicked] = useState<string[]>([]);
  // A row that left the list is not acted on.
  const chosen = useMemo(
    () => orders.map((order) => order.id).filter((id) => picked.includes(id)),
    [orders, picked]
  );
  const all = orders.length > 0 && chosen.length === orders.length;
  return {
    chosen,
    all,
    toggle: (id: string) =>
      setPicked(chosen.includes(id) ? chosen.filter((one) => one !== id) : [...chosen, id]),
    toggleAll: () => setPicked(all ? [] : orders.map((order) => order.id)),
    clear: () => setPicked([]),
  };
}

/** A target there is no way back from: it says how many orders it closes. */
const askTerminal = (status: OrderStatus, count: number) =>
  askConfirm(
    t("orders.bulk.ask", { count: numberFormat.format(count), status: statuses[status].label }),
    { detail: t("orders.bulk.terminal"), confirmLabel: t("orders.bulk.askYes"), destructive: true }
  );

export function useBulk({ scope, orders, onDone, onFailure }: Props) {
  const selection = useSelection(orders);
  const { chosen, clear } = selection;
  const [bulkStatus, setBulkStatus] = useState<OrderStatus | "">("");
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<BulkSummary | null>(null);
  const over = chosen.length > BULK_ORDER_LIMIT;
  const ready = Boolean(bulkStatus) && chosen.length > 0 && !over && !busy;

  async function run() {
    if (!ready) return;
    setBusy(true);
    setSummary(null);
    // ق-219: the version THIS screen saw — a stale board is refused per order, not overwritten.
    const seen = chosen.map((orderId) => ({
      orderId,
      expectedVersion: orders.find((order) => order.id === orderId)?.version,
    }));
    try {
      const answer = await api<BulkSummary>(`${basePath(scope)}/bulk-status`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ toStatus: bulkStatus, orders: seen }),
      });
      setSummary(answer);
      clear();
      onDone();
    } catch (error) {
      onFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function request() {
    if (!ready || !bulkStatus) return;
    if (TERMINAL_STATUSES.includes(bulkStatus) && !(await askTerminal(bulkStatus, chosen.length)))
      return;
    await run();
  }

  return { ...selection, bulkStatus, setBulkStatus, busy, over, ready, summary, request };
}

export type Bulk = ReturnType<typeof useBulk>;
