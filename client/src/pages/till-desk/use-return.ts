/** ق-522 — one return from the number on the paper to the money in the customer's hand. */
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { dashboardApi, DashboardApiError, failureText } from "@/lib/dashboard-api";
import { optional } from "@/lib/net";
import type { TillReturnReason } from "@shared/pos/refund";
import type { Desk } from "./use-desk";
import { type Made, owed, type Pick, picked, type Picks, type Sale, type SaleLine } from "./shared";

type Found = { sales: Sale[] };
type Reply = { return: { refundIqd: number; at: string } };

/** The receipt being looked for, and the last sales for the one who lost theirs. */
function useFinder({ base, waiting }: Desk, open: (sale: Sale) => void) {
  const [last, setLast] = useState<Sale[] | null>(null);
  const [several, setSeveral] = useState<Sale[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const reply = await optional<Found>(`${base}/pos/returns/recent`);
    if (reply) setLast(reply.sales);
  }, [base]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  function choose(sale: Sale) {
    if (sale.closed) return setFailure(t("back.closed", { number: sale.number }));
    setFailure(null);
    setSeveral([]);
    open(sale);
  }
  async function find(typed: string) {
    const number = typed.trim();
    if (!number || busy) return;
    setBusy(true);
    setFailure(null);
    setSeveral([]);
    try {
      const url = `${base}/pos/returns/sale?number=${encodeURIComponent(number)}`;
      const { sales } = await dashboardApi<Found>(url, { background: true });
      setOffline(false);
      if (sales.length > 1) setSeveral(sales);
      else if (sales[0]) choose(sales[0]);
      else setFailure(t(waiting() ? "back.noneYet" : "back.none", { number }));
    } catch (error) {
      if (error instanceof DashboardApiError && error.status === 0) setOffline(true);
      else setFailure(failureText(error));
    } finally {
      setBusy(false);
    }
  }
  return { last, refresh, several, failure, offline, busy, find, choose };
}

/** Which pieces and why; `idRef` is the return they make. */
function usePicks() {
  const [picks, setPicks] = useState<Picks>({});
  const [reason, setReason] = useState<TillReturnReason | null>(null);
  // Pressed again after a lost answer, it is the same return; changed since, it is another.
  const idRef = useRef<string | null>(null);
  function pick(line: SaleLine, more: Partial<Pick>) {
    idRef.current = null;
    setPicks((prev) => ({ ...prev, [line.itemId]: { ...picked(prev, line), ...more } }));
  }
  function because(why: TillReturnReason) {
    idRef.current = null;
    setReason(why);
  }
  function startOver() {
    idRef.current = null;
    setPicks({});
    setReason(null);
  }
  return { picks, reason, idRef, pick, because, startOver };
}

export function useReturn(desk: Desk) {
  const { base, device } = desk;
  const [sale, setSale] = useState<Sale | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const choice = usePicks();
  const { picks, reason, idRef, startOver } = choice;

  function open(next: Sale | null) {
    startOver();
    setSale(next);
    setMade(null);
    setRefused(null);
    if (!next) void finder.refresh();
  }
  const finder = useFinder(desk, open);

  async function send() {
    if (!sale || !reason || !device || sending) return;
    idRef.current ??= crypto.randomUUID();
    const lines = Object.entries(picks)
      .filter(([, entry]) => entry.quantity > 0)
      .map(([itemId, entry]) => ({ itemId, ...entry }));
    const body = { returnId: idRef.current, deviceId: device.id, orderId: sale.orderId, reason };
    setSending(true);
    setRefused(null);
    try {
      const reply = await dashboardApi<Reply>(`${base}/pos/returns`, {
        method: "POST",
        body: JSON.stringify({ ...body, refundIqd: owed(sale, picks), lines }),
      });
      setMade({ sale, picks, reason, ...reply.return });
    } catch (error) {
      setRefused(failureText(error));
    } finally {
      setSending(false);
    }
  }
  return { ...choice, finder, sale, made, refused, sending, send, open };
}

export type ReturnView = ReturnType<typeof useReturn>;
