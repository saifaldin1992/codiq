/** ق-522 — the pages opened from the till stand on what it kept: the device, and its paper. */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLocation } from "wouter";
import { getTillQueue } from "@/lib/till-queue";
import type { PosDevice } from "../till/shared";
import { FROM_TILL } from "../till/use-panels";
import { useTillPrint } from "../till/use-print";

export function useDesk(slug: string) {
  const base = `/api/merchant/stores/${encodeURIComponent(slug)}`;
  const queue = useMemo(() => getTillQueue(slug), [slug]);
  const queueState = useSyncExternalStore(queue.subscribe, queue.getSnapshot);
  const [device, setDevice] = useState<PosDevice | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let left = false;
    void Promise.all([queue.loadDevice<PosDevice>(), queue.init()]).then(([kept]) => {
      if (left) return;
      setDevice(kept);
      setReady(true);
    });
    return () => {
      left = true;
    };
  }, [queue]);
  const printer = useTillPrint({ base, slug, queue, device });
  /** Sales of this device the server has not got yet. */
  const waiting = () => queue.getSnapshot().pending;
  const [, navigate] = useLocation();
  /** One step back to the till that opened this page; from a bookmark, the till takes its place. */
  function toTill() {
    if ((window.history.state as typeof FROM_TILL | null)?.fromTill) return window.history.back();
    navigate(`/merchant/stores/${encodeURIComponent(slug)}/till`, { replace: true });
  }
  return { base, slug, toTill, device, ready, printer, queueState, waiting };
}

export type Desk = ReturnType<typeof useDesk>;
