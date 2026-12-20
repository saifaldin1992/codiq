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
 * A guest's purchase holds the turn for its cart merge AND its checkout (both serializable, both
 * on the store's carts); the checkout inside it sees the turn is already held and runs on.
 * The line is short-lived — an entry leaves the map when its store has nothing waiting — and
 * bounded: past MAX_WAITING a shopper is told the shop is busy at once instead of joining a
 * queue he would time out in.
 *
 * Across stores, a second gate: one checkout transaction at a time in this process, the rest
 * wait their turn (FIFO). Measured (run-load.mjs, 100 stores, 20 shoppers buying at once in
 * different stores): while a platform is young each index is a page or two that every store
 * shares, and SERIALIZABLE checkouts in DIFFERENT stores abort each other over those pages —
 * 4 at a time gave 171 orders and 24 «مزدحمة» in ten seconds, 2 at a time 227 and 6, one at a
 * time 194 and none. More at once only buys aborts; one at a time sells ~18–20 a second here,
 * and a second server instance still races this one, which the retry loop absorbs.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { HttpError } from "../../auth/auth.errors.js";

const MAX_WAITING = 200;
const CHECKOUT_SLOTS = 1;
const MAX_WAITING_ALL = 300;
let running = 0;
const queued: Array<() => void> = [];
const lines = new Map<string, { tail: Promise<unknown>; waiting: number }>();
/** The store whose turn the current request holds — a nested call does not queue. */
const holding = new AsyncLocalStorage<string>();

function busy(): HttpError {
  return new HttpError(
    503,
    "TRANSACTION_CONTENTION",
    "الخدمة مزدحمة هذه اللحظة ولم تكتمل العملية. أعد المحاولة بعد ثوانٍ — لم يُخصم شيء ولم يُسجَّل طلب."
  );
}

/** Runs `work` once one of the process's checkout slots is free. */
async function inSlot<T>(work: () => Promise<T>): Promise<T> {
  if (running >= CHECKOUT_SLOTS) {
    if (queued.length >= MAX_WAITING_ALL) throw busy();
    await new Promise<void>((resolve) => queued.push(resolve));
  } else running += 1;
  try {
    return await work();
  } finally {
    const next = queued.shift();
    if (next) next();
    else running -= 1;
  }
}

export async function inStoreLine<T>(storeId: string, work: () => Promise<T>): Promise<T> {
  // Already holding a turn (and so the process's one slot): run on. Queueing again would wait
  // on the slot this very request holds.
  if (holding.getStore()) return work();
  const mine = () => holding.run(storeId, () => inSlot(work));
  const line = lines.get(storeId) ?? { tail: Promise.resolve(), waiting: 0 };
  if (line.waiting >= MAX_WAITING) throw busy();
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
