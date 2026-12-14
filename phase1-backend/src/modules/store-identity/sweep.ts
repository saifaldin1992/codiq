/**
 * Ideas study ل-6 (ق-289) — the worker pass that keeps the rule: a listed store whose 30 days
 * ran out unverified leaves the market (its own site is untouched). `market_hidden_unverified`
 * remembers why, so the owner's approval brings it back without anyone relisting it by hand.
 */
import { prisma } from "../../db/prisma.js";

const UNVERIFIED_NOTE = "لم يُوثَّق المتجر خلال المهلة — يعود إلى السوق حين يُوثَّق.";

export async function hideUnverifiedStores(now = new Date()) {
  const { count } = await prisma.store.updateMany({
    where: { marketStatus: "listed", identityVerifiedAt: null, identityDueAt: { lte: now } },
    data: {
      marketStatus: "delisted",
      marketStatusAt: now,
      marketStatusNote: UNVERIFIED_NOTE,
      marketHiddenUnverified: true,
    },
  });
  return { hidden: count };
}
