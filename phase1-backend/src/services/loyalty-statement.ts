/**
 * A shopper's own points at one store: the balance, the lots it is made of, what is spendable now
 * and what waits for the return window (LOY-2), and the paged log.
 */
import { prisma } from "../db/prisma.js";
import { loyaltyHoldHooks, spendableHolding } from "./loyalty-hold.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "./list-page.js";
import {
  SIGN,
  loyaltyBalance,
  loyaltyHolding,
  loyaltySettings,
  type LoyaltyLot,
} from "./loyalty.service.js";
import { dbForStore } from "../db/tenant-router.js";

/** The cursor's list kind. One per list, so a cursor cannot cross lists. */
const LOYALTY_ENTRIES_KIND = "storefront.account.loyalty";

/**
 * The shopper's own statement: his balance and where it came from.
 * D-18: `entries` was a fixed 50 rows with no page 2, so a shopper who has been
 * earning points for a year could not see where the older ones came from —
 * which is the only question this statement answers.
 */
const lotView = (lot: LoyaltyLot) => ({
  points: lot.points,
  pointValueIqd: lot.pointValueIqd,
  earnedAt: lot.earnedAt,
});

/** The till offers only `spendable`, walking only the mature lots. */
function holdSummary(holding: { lots: LoyaltyLot[]; points: number }) {
  const split = spendableHolding(holding);
  return {
    spendable: split.spendable,
    pending: split.pending,
    pendingReleaseAt: split.nextReleaseAt,
    holdDays: loyaltyHoldHooks.holdDays,
    spendableLots: split.lots.map(lotView),
  };
}

export async function loyaltyStatement(
  storeId: string,
  customerId: string,
  rawLimit?: unknown,
  rawCursor?: unknown
) {
  const limit = parseListLimit(rawLimit, 100, 50);
  const cursor = await readListCursor(LOYALTY_ENTRIES_KIND, rawCursor);
  const settings = await loyaltySettings(prisma, storeId);
  const [balance, holding, entries] = await Promise.all([
    loyaltyBalance(prisma, storeId, customerId),
    loyaltyHolding(prisma, storeId, customerId, settings),
    (await dbForStore(storeId)).loyaltyEntry.findMany({
      where: { storeId, customerId, ...keysetWhere("createdAt", "desc", cursor) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: {
        id: true,
        kind: true,
        points: true,
        valueIqd: true,
        pointValueIqd: true,
        createdAt: true,
        order: { select: { id: true, orderNumber: true } },
      },
    }),
  ]);
  return {
    enabled: settings.enabled,
    pointValueIqd: settings.pointValueIqd,
    earnPer1000: settings.earnPer1000,
    // Two computations of the same number: the signed sum of the log, and the
    // fold that produces the lots. They are asserted equal in cd5 rather than
    // trusted, because the day they disagree the shopper is being shown a lie
    // and only one of them can be the reason.
    balance,
    // LOY-1: EXACT, not an estimate. Every remaining point priced at the rate it
    // was earned at, so this is the figure redemption will actually give him —
    // it used to be `balance × today's rate`, which a rate cut made a promise
    // the checkout would then break.
    balanceValueIqd: holding.valueIqd,
    // The lots themselves travel, oldest first, so a screen can price ANY
    // redemption he is considering without asking the server to guess for him.
    lots: holding.lots.map(lotView),
    // LOY-2: what he can spend now, what waits for the return window, and when it is released.
    ...holdSummary(holding),
    ...(() => {
      const { page, nextCursor } = pageOf(entries, limit, (last) =>
        encodeListCursor(LOYALTY_ENTRIES_KIND, last.createdAt, last.id)
      );
      return {
        entries: page.map((entry) => ({
          ...entry,
          signedPoints: (SIGN[entry.kind] ?? 0) * entry.points,
        })),
        nextCursor,
      };
    })(),
  };
}
