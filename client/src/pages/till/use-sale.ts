/**
 * ق-135 — «حصّل»: the cash panel, and one sale through the queue. IDEMPOTENCY IS THE TILL'S JOB:
 * the ticket id is minted once, when the panel first opens on this cart, and a retry reuses it.
 */
import { type RefObject, useCallback, useRef, useState } from "react";
import { doneSale, saleRecord, soldLinesOf } from "./sale";
import { type DoneSale, parseIqd, type PosDevice, type TillQueue } from "./shared";
import type { useTillCart } from "./use-cart";
import type { useTillCatalog } from "./use-catalog";
import type { useTillPrint } from "./use-print";

type Needs = {
  queue: TillQueue;
  device: PosDevice | null;
  choosing: boolean;
  basket: ReturnType<typeof useTillCart>;
  takeSold: ReturnType<typeof useTillCatalog>["takeSold"];
  printer: ReturnType<typeof useTillPrint>;
  ticketRef: RefObject<string | null>;
  focusScan: () => void;
};

export function useTillSale(needs: Needs) {
  const { queue, device, choosing, basket, takeSold, printer, ticketRef, focusScan } = needs;
  const { cart, discount, total, emptyCart } = basket;
  const [payment, setPayment] = useState<{ received: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const received = payment ? parseIqd(payment.received) : 0;
  const inFlight = useRef(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [revoked, setRevoked] = useState(false);
  const [done, setDone] = useState<DoneSale | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  const openPayment = useCallback(() => {
    if (!device || choosing || cart.length === 0 || submitting || done || revoked || payment)
      return;
    if (!ticketRef.current) ticketRef.current = crypto.randomUUID();
    setPayError(null);
    setPayment({ received: "" });
  }, [device, choosing, cart.length, submitting, done, revoked, payment, ticketRef]);

  function dropPayment() {
    setPayment(null);
    setPayError(null);
  }

  function closePayment() {
    // Closing MID-FLIGHT is refused: the in-flight 201 would land on whatever
    // cart the cashier rings next and wipe it from a stale closure. Money and
    // server state stay right either way (same ticketId) — the guard protects
    // the SCREEN from lying for a second.
    if (submitting) return;
    // The ticket id survives the close: same cart, same sale, same id.
    dropPayment();
    focusScan();
  }

  async function sell(ticketId: string, device: PosDevice) {
    const soldLines = soldLinesOf(cart);
    const ownerKey = queue.activeOwnerKey();
    const receiptNumber = await printer.takeNumber(ticketId);
    const money = { discount, total, received };
    const by = { ownerKey, device, cashier: printer.cashier };
    const record = saleRecord({ ticketId, receiptNumber, cart, soldLines, ...money, ...by });
    const outcome = await queue.confirmEnqueue(record);
    // Money that would die with a reload — hard failure, never silent:
    // the panel stays open with the lines and total for the paper copy.
    if (outcome.kind === "unsaved") return setSaveFailed(true);
    if (outcome.kind === "revoked") return setRevoked(true);
    // Cart intact, same ticketId — the confirm button IS the retry.
    if (outcome.kind === "rejected") return setPayError(outcome.message);
    takeSold(soldLines);
    setDone(doneSale(record, outcome));
    emptyCart();
    setPayment(null);
    ticketRef.current = null;
    if (printer.look.receipt.auto) printer.printSale(record);
  }

  async function confirmSale() {
    const ticketId = ticketRef.current;
    // The ref, not the state: state updates flush AFTER the second click of a
    // fast double-click has already dispatched. The server would dedupe the
    // sale anyway (UNIQUE on the ticket), but the optimistic stock decrement
    // would run twice and the done card would flash «replayed» at the cashier.
    if (!device || !payment || submitting || inFlight.current || !ticketId) return;
    inFlight.current = true;
    setSubmitting(true);
    setPayError(null);
    setSaveFailed(false);
    try {
      await sell(ticketId, device);
    } catch (error) {
      // Cart intact, same ticketId — the confirm button IS the retry.
      setPayError(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setSubmitting(false);
      inFlight.current = false;
    }
  }

  const panel = { payment, setPayment, received, openPayment, closePayment, dropPayment };
  const result = { done, setDone, revoked, setRevoked, saveFailed, setSaveFailed };
  return { ...panel, submitting, payError, confirmSale, ...result };
}
