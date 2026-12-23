/**
 * ق-428 — heavy work takes turns. One small server answers the shopper's page and also resizes a
 * picture, packs a store's full copy and reads one back; `turns(…)` lets that many run at once,
 * in the order they came, and keeps the rest waiting — up to `waiting` of them, after which a new
 * one is told to come back in a while, before it holds any memory.
 */
import { HttpError } from "../../auth/auth.errors.js";

type Options = { atOnce: number; waiting: number; busy: string };
type Turns = <T>(work: () => Promise<T>) => Promise<T>;

export function turns({ atOnce, waiting, busy }: Options): Turns {
  let running = 0;
  const line: Array<() => void> = [];
  return async (work) => {
    if (running >= atOnce) {
      if (line.length >= waiting) throw new HttpError(503, "SERVER_BUSY", busy);
      // The one who finishes hands its place over, so `running` never dips for a newcomer.
      await new Promise<void>((start) => line.push(start));
    } else running += 1;
    try {
      return await work();
    } finally {
      const next = line.shift();
      if (next) next();
      else running -= 1;
    }
  };
}
