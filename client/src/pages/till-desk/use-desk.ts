/** ق-522 — the pages opened from the till stand on what it kept: the device, and its paper. */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getTillQueue } from "@/lib/till-queue";
import type { PosDevice } from "../till/shared";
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
  const till = `/merchant/stores/${encodeURIComponent(slug)}/till`;
  return { base, slug, till, device, ready, printer, queueState, waiting };
}

export type Desk = ReturnType<typeof useDesk>;
