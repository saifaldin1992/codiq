/**
 * ق-132, ق-135, ق-142 — the till as one screen: the device, the catalogue, the scan box, the cart,
 * the sale, and the offline queue behind them.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { getTillQueue } from "@/lib/till-queue";
import { registerTillServiceWorker, updateTillServiceWorker } from "@/lib/till-sw";
import type { TillQueue } from "./shared";
import { useTillCart } from "./use-cart";
import { useTillCatalog } from "./use-catalog";
import { useTillDevices } from "./use-devices";
import { useTillSale } from "./use-sale";
import { useTillSearch } from "./use-search";

/** The queue opens before anything asks it, and a long-lived till looks for a deploy. */
function useQueueStart(queue: TillQueue) {
  useEffect(() => {
    void queue.init();
    registerTillServiceWorker();
    updateTillServiceWorker();
    // 'online' is a HINT: the queue's own flush concludes reachability from fetch outcomes. It is
    // also the moment a long-lived till checks for a deploy.
    window.addEventListener("online", updateTillServiceWorker);
    return () => window.removeEventListener("online", updateTillServiceWorker);
  }, [queue]);
}

/** While the offline pill is up, its «منذ …» moves with the clock. */
function useAgeTick(shown: boolean) {
  const [, setAgeTick] = useState(0);
  useEffect(() => {
    if (!shown) return;
    const timer = window.setInterval(() => setAgeTick((n) => n + 1), 60_000);
    return () => window.clearInterval(timer);
  }, [shown]);
}

/** The scan box, which takes the focus back whenever no panel owns it. */
function useScanBox() {
  const scanRef = useRef<HTMLInputElement>(null);
  // ق-142: the scan box takes focus back on the NEXT FRAME — long enough for F2 to open the
  // payment panel, whose first digits this focus would then steal into the search box. The
  // frame lands only while the scan box is still the screen; a panel owns focus until it
  // closes, and every close path calls focusScan again.
  const modalOwnsFocusRef = useRef(false);
  const focusScan = useCallback(() => {
    requestAnimationFrame(() => {
      if (!modalOwnsFocusRef.current) scanRef.current?.focus();
    });
  }, []);
  return { scanRef, modalOwnsFocusRef, focusScan };
}

function useTillParts(slug: string) {
  const base = `/api/merchant/stores/${encodeURIComponent(slug)}`;
  // The ticket id lives OUTSIDE the payment panel's state on purpose: closing
  // the panel and reopening it without touching the cart must reuse the same
  // id, so a retry after a lost response stays a replay, never a second sale.
  const ticketRef = useRef<string | null>(null);
  const freshTicket = useCallback(() => {
    ticketRef.current = null;
  }, []);
  const box = useScanBox();
  const { focusScan } = box;
  const queue = useMemo(() => getTillQueue(slug), [slug]);
  const queueState = useSyncExternalStore(queue.subscribe, queue.getSnapshot);
  const [queueOpen, setQueueOpen] = useState(false);
  useQueueStart(queue);
  const devices = useTillDevices(base, { slug, queue, freshTicket, focusScan });
  const catalog = useTillCatalog(base, queue);
  const finder = useTillSearch(base, catalog.sellable);
  const basket = useTillCart(freshTicket, focusScan);
  const { device, choosing } = devices;
  const { takeSold } = catalog;
  const sale = useTillSale({ queue, device, choosing, basket, takeSold, ticketRef, focusScan });
  const queued = { queue, queueState, queueOpen, setQueueOpen };
  return {
    slug,
    freshTicket,
    ...box,
    ...queued,
    ...devices,
    ...catalog,
    ...finder,
    ...basket,
    ...sale,
  };
}

export function useTill(slug: string) {
  const parts = useTillParts(slug);
  const { queue, queueState, focusScan, device, modalOwnsFocusRef, setRevoked } = parts;
  const { payment, done, revoked, choosing, queueOpen } = parts;
  // A LAYOUT effect: a rAF callback runs BEFORE paint and a passive effect after it, so a
  // passive update would reach the pending frame one frame too late — the damaging one.
  useLayoutEffect(() => {
    modalOwnsFocusRef.current = Boolean(payment || done || revoked || choosing || queueOpen);
  });
  // A fresh DEVICE_REVOKED met by the background flush raises the same screen
  // the direct confirm path does.
  useEffect(() => {
    if (queueState.halt === "revoked") setRevoked(true);
  }, [queueState.halt, setRevoked]);
  const showOfflinePill = queueState.offline || parts.catalogFromSnapshot;
  useAgeTick(showOfflinePill);
  useEffect(() => {
    if (device) focusScan();
  }, [device, focusScan]);

  /** Runs, then hands the keyboard back to the scan box. */
  const thenScan = (act: () => void) => () => {
    act();
    focusScan();
  };
  function reloadAfterRevoke() {
    parts.freshTicket();
    setRevoked(false);
    parts.dropPayment();
    parts.forgetDevice();
    // The halt was THIS pairing's; the new pairing decides the queue's fate.
    queue.resetHalt();
    void parts.loadDevices();
  }
  function scanned() {
    // Exactly one exact-SKU match adds instantly (the barcode-scanner path); anything else leaves
    // the filtered grid to pick from.
    const hits = parts.exactMatches();
    if (hits.length !== 1) return;
    parts.addLine(hits[0]!.product, hits[0]!.variant);
    parts.setSearch("");
  }
  return {
    ...parts,
    showOfflinePill,
    reloadAfterRevoke,
    scanned,
    clearCart() {
      parts.clearCart();
      parts.setSaveFailed(false);
    },
    newSale: thenScan(() => {
      parts.setDone(null);
      parts.setSearch("");
    }),
    clearSearch: thenScan(() => parts.setSearch("")),
    closeQueue: thenScan(() => parts.setQueueOpen(false)),
    closeChooser: thenScan(() => parts.setChoosing(false)),
  };
}

export type TillView = ReturnType<typeof useTill>;
