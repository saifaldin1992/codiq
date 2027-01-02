/**
 * Phase 23 — one store's checkouts take turns inside this server.
 *
 * MEASURED, not guessed (pnpm checkout:race, 60 shoppers on the last 10 units of one product):
 * under SERIALIZABLE, a checkout that waits for another's FOR UPDATE on the same variant and
 * then finds it changed cannot continue — PostgreSQL aborts it (40001) and it starts again.
 * Sixty at once turned into ~800 aborted transactions, ten orders, and 43–46 shoppers told
 * «الخدمة مزدحمة» after six retries, while the units were still there to sell or had plainly
 * sold out. In line, each checkout reads what the one before it committed: no abort, and every
 * shopper gets a real answer — his order, or «نفدت الكمية».
 *
 * It is per store and per process. Other stores never wait for this one; a second server
 * instance still races this one, which the retry loop absorbs (two contenders, not sixty).
 * A guest's purchase holds the turn for his details AND its checkout; the checkout inside it sees
 * the turn is already held and runs on. The line is short-lived — an entry leaves the map when
 * its store has nothing waiting — and bounded: past MAX_WAITING a shopper is told the shop is
 * busy at once. So is one whose turn comes after WAIT_MS: his browser gives up at thirty seconds,
 * and an order placed after that is one he does not know of.
 *
 * ق-580 — ACROSS STORES, a second gate around the checkout transaction alone: CHECKOUT_PLACES
 * run together. While a platform is young every index is a page or two that all stores share, so
 * checkouts in DIFFERENT stores still abort each other; the one that lost runs again ALONE —
 * after those running, before those waiting — so it cannot lose to this server a second time.
 * Measured (run-load.mjs, 300 stores, 20 shoppers at once, the database 10 ms away, five
 * connections), against one at a time: 40 stores with no orders, 42 and 42 in the same time; 300
 * stores with 87,000 orders, 43 and 74, and the middle shopper waits 4.1 s, not 9.4. No «مزدحمة»
 * in any run. Three leave most of a server's connections to browsing: two of those five, and seven
 * of the ten a server asks for on Neon (db/database-url.ts).
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { HttpError } from "../../auth/auth.errors.js";

const MAX_WAITING = 200;
const MAX_WAITING_ALL = 300;
const WAIT_MS = 20_000;
export const CHECKOUT_PLACES = 3;

let free = CHECKOUT_PLACES;
const queued: Array<{ places: number; enter: () => void }> = [];
const lines = new Map<string, { tail: Promise<unknown>; waiting: number }>();
/** Set while the current request holds a store's turn: the moment it stops waiting. */
const holding = new AsyncLocalStorage<number>();

function busy(): HttpError {
  return new HttpError(
    503,
    "TRANSACTION_CONTENTION",
    "الخدمة مزدحمة هذه اللحظة ولم تكتمل العملية. أعد المحاولة بعد ثوانٍ — لم يُخصم شيء ولم يُسجَّل طلب."
  );
}

/** Lets in whoever is first, while there is room for him; nobody passes him. */
function admit() {
  while (queued.length && queued[0].places <= free) {
    const next = queued.shift()!;
    free -= next.places;
    next.enter();
  }
}

/** One checkout transaction. `alone`: it lost a race, and runs again with no other beside it. */
export async function inCheckoutPlace<T>(alone: boolean, work: () => T | Promise<T>): Promise<T> {
  if (!alone && queued.length >= MAX_WAITING_ALL) throw busy();
  const places = alone ? CHECKOUT_PLACES : 1;
  await new Promise<void>((enter) => {
    queued[alone ? "unshift" : "push"]({ places, enter });
    admit();
  });
  try {
    if (!alone && Date.now() > (holding.getStore() ?? Infinity)) throw busy();
    return await work();
  } finally {
    free += places;
    admit();
  }
}

export async function inStoreLine<T>(storeId: string, work: () => Promise<T>): Promise<T> {
  // Already holding a turn: run on. Queueing again would wait for this very request.
  if (holding.getStore()) return work();
  const line = lines.get(storeId) ?? { tail: Promise.resolve(), waiting: 0 };
  if (line.waiting >= MAX_WAITING) throw busy();
  const until = Date.now() + WAIT_MS;
  const mine = () => {
    if (Date.now() > until) throw busy();
    return holding.run(until, work);
  };
  line.waiting += 1;
  lines.set(storeId, line);
  const turn = line.tail.then(mine, mine);
  line.tail = turn.catch(() => undefined);
  try {
    return await turn;
  } finally {
    line.waiting -= 1;
    if (line.waiting === 0 && lines.get(storeId) === line) lines.delete(storeId);
  }
}
