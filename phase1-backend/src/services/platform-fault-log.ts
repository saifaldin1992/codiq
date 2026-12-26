/**
 * ق-529 — a fault as the owner reads it: which part of the platform, since when, how often, and in
 * which stores. One place that keeps failing is one row; half an hour of quiet ends it by itself,
 * and it is open for him once it repeated.
 */
import { prisma } from "../db/prisma.js";

/** So long without a new one, and the fault is over. */
export const FAULT_QUIET_MS = 30 * 60 * 1000;
/** Once may be a passing thing. This many in one row is a fault. */
export const FAULT_REPEATS = 3;

export type WaitingFault = {
  place: string;
  count: number;
  requestId?: string;
  /** Its stores, by address. */
  stores: Map<string, number>;
};

type FaultPart = "shop" | "market" | "desk" | "till" | "search" | "jobs" | "office";

/** The first that fits: a till's and a search's routes stand under the store's and the market's. */
const PARTS: readonly [RegExp, FaultPart][] = [
  [/^job:/, "jobs"],
  [/\/pos(\/|$)/, "till"],
  [/\/search(\/|$)/, "search"],
  [/ \/store\//, "shop"],
  [/ \/market(\/|$)/, "market"],
  [/ \/(merchant|staff)(\/|$)| \/auth\/(merchant|staff)\//, "desk"],
];

export const partOf = (place: string): FaultPart =>
  PARTS.find(([mark]) => mark.test(place))?.[1] ?? "office";

/** What stops a shopper from ordering, or a merchant from entering his dashboard: a red light. */
const STOPS: readonly [RegExp, string][] = [
  [/ \/(store\/:storeSlug|market)\/checkout/, "checkout"],
  [/ \/(store\/:storeSlug|market)\/cart/, "cart"],
  [/^GET \/store\/:storeSlug\/(public-config|products(\/:productId)?)$/, "pages"],
  [/^GET \/market\/(home|products(\/:productId)?)$/, "pages"],
  [/ \/auth\/(merchant|staff)\/.*login$/, "entry"],
  [/^GET \/(merchant|staff\/stores\/:storeSlug)\/session$/, "entry"],
];

/** The step it stops, or null when the sale goes on. */
export const stoppedStep = (place: string) => STOPS.find(([mark]) => mark.test(place))?.[1] ?? null;

/** Adds what was counted to the open row of its place, or opens one. */
export async function keepFaults(seen: WaitingFault[], now: Date) {
  for (const fault of seen) {
    const stores = await prisma.store.findMany({
      where: { slug: { in: Array.from(fault.stores.keys()) } },
      select: { id: true, slug: true },
    });
    await prisma.$transaction(async (tx) => {
      // Two servers may write the same place in the same moment: one after the other.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`fault:${fault.place}`}))`;
      const open = await tx.platformFault.findFirst({
        where: { place: fault.place, lastAt: { gt: new Date(now.valueOf() - FAULT_QUIET_MS) } },
        orderBy: { lastAt: "desc" },
        select: { id: true },
      });
      const last = { lastAt: now, lastRequestId: fault.requestId ?? null };
      const { id: faultId } = open
        ? await tx.platformFault.update({
            where: { id: open.id },
            data: { times: { increment: fault.count }, ...last },
          })
        : await tx.platformFault.create({
            data: {
              part: partOf(fault.place),
              place: fault.place,
              times: fault.count,
              openedAt: now,
              ...last,
            },
          });
      for (const { id: storeId, slug } of stores) {
        const times = fault.stores.get(slug) ?? 1;
        await tx.platformFaultStore.upsert({
          where: { faultId_storeId: { faultId, storeId } },
          create: { faultId, storeId, times },
          update: { times: { increment: times } },
        });
      }
    });
  }
}
