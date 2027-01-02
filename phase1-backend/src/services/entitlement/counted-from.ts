/**
 * ق-559 — the day a merchant's month begins for his plan's counts: the month's first in Baghdad,
 * or the day he moved to a smaller plan within it, so that plan's orders and codes are whole for
 * the rest of the month. The month after counts from its own first.
 */
import { Prisma } from "@prisma/client";
import type { DbClient } from "./plans.js";
import { monthStartBaghdad } from "./usage.js";

export async function countedFrom(client: DbClient, merchantId: string, now: Date) {
  const month = monthStartBaghdad(now);
  const held = await client.merchantSubscription.findFirst({
    where: { merchantId, status: "active" },
    select: { countsFrom: true },
  });
  return held?.countsFrom && held.countsFrom > month ? held.countsFrom : month;
}

/** The same in a pass over many merchants, for the active subscription aliased `s`. */
export const countedFromOf = (now: Date) =>
  Prisma.sql`GREATEST(${monthStartBaghdad(now)}::timestamptz, s.counts_from)`;
