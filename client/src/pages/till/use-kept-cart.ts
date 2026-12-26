/**
 * ق-520 — the cart outlives the page: a reload, a power cut or the way out to the dashboard. It is
 * kept with its ticket, so one whose sale is already in the queue is not rung twice. One tab of the
 * till keeps it; the next takes over when that one closes.
 */
import { type RefObject, useEffect, useRef, useState } from "react";
import { type CartLine, DAY_MS, type TillQueue } from "./shared";
import type { useTillCart } from "./use-cart";

type KeptCart = { lines: CartLine[]; discountText: string; ticketId: string | null; at: number };
/** Yesterday's cart is nobody's, and its prices may have changed. */
const KEPT_FOR_MS = DAY_MS / 2;

/** Holds this till's cart until the tab closes; true once it does. */
function useOnlyKeeper(slug: string) {
  const [keeper, setKeeper] = useState(false);
  useEffect(() => {
    if (!navigator.locks) return setKeeper(true);
    const gone = new AbortController();
    let letGo = () => {};
    const held = () =>
      new Promise<void>((resolve) => {
        letGo = resolve;
        if (gone.signal.aborted) resolve();
        else setKeeper(true);
      });
    navigator.locks
      .request(`codiq-till-cart:${slug}`, { signal: gone.signal }, held)
      .catch(() => undefined); // left while waiting
    return () => {
      gone.abort();
      letGo();
      setKeeper(false);
    };
  }, [slug]);
  return keeper;
}

async function readKept(queue: TillQueue): Promise<KeptCart | null> {
  const kept = await queue.loadDevice<KeptCart>("cart");
  if (!kept?.lines?.length || Date.now() - kept.at > KEPT_FOR_MS) return null;
  const rung = queue.getSnapshot().records.some((record) => record.ticketId === kept.ticketId);
  return rung ? null : kept;
}

type Needs = {
  slug: string;
  queue: TillQueue;
  basket: ReturnType<typeof useTillCart>;
  ticketRef: RefObject<string | null>;
  /** The ticket is minted when the panel opens, so that moment is kept too. */
  paying: boolean;
};

export function useKeptCart({ slug, queue, basket, ticketRef, paying }: Needs) {
  const keeper = useOnlyKeeper(slug);
  const { cart, discountText, restore } = basket;
  const [ready, setReady] = useState(false);
  const empty = useRef(true);
  useEffect(() => {
    empty.current = cart.length === 0;
  }, [cart]);

  useEffect(() => {
    if (!keeper) return;
    let left = false;
    void readKept(queue).then((kept) => {
      if (left) return;
      if (kept && empty.current) {
        ticketRef.current = kept.ticketId;
        restore(kept.lines, kept.discountText);
      }
      setReady(true);
    });
    return () => {
      left = true;
      setReady(false);
    };
  }, [keeper, queue, restore, ticketRef]);

  useEffect(() => {
    if (!ready) return;
    const kept = { lines: cart, discountText, ticketId: ticketRef.current, at: Date.now() };
    void queue.saveDevice<KeptCart>(kept, "cart");
  }, [ready, cart, discountText, paying, queue, ticketRef]);
}
