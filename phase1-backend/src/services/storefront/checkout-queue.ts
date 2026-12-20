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
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { HttpError } from "../../auth/auth.errors.js";

const MAX_WAITING = 200;
const lines = new Map<string, { tail: Promise<unknown>; waiting: number }>();
/** The stores whose turn the current request already holds — a nested call does not queue. */
const holding = new AsyncLocalStorage<ReadonlySet<string>>();

export async function inStoreLine<T>(storeId: string, work: () => Promise<T>): Promise<T> {
  const held = holding.getStore();
  if (held?.has(storeId)) return work();
  const mine = () => holding.run(new Set([...Array.from(held ?? []), storeId]), work);
  const line = lines.get(storeId) ?? { tail: Promise.resolve(), waiting: 0 };
  if (line.waiting >= MAX_WAITING)
    throw new HttpError(
      503,
      "TRANSACTION_CONTENTION",
      "الخدمة مزدحمة هذه اللحظة ولم تكتمل العملية. أعد المحاولة بعد ثوانٍ — لم يُخصم شيء ولم يُسجَّل طلب."
    );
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
