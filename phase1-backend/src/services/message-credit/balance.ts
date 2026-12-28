/**
 * ق-516 — what a merchant has left, and what one message takes from it: the month's codes first,
 * then the extra he bought, which waits for him past the month's end. All his stores draw on one
 * credit, so its lines are the platform desk's, not one store's. The balance is never stored; it
 * is the sum of its lines.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import type { DbClient } from "../entitlement/plans.js";
import { countedFromOf } from "../entitlement/counted-from.js";
import type { PhoneChannel } from "../phone-codes/provider.js";
import { monthlyCodes } from "./allowance.js";
import { creditSettings } from "./settings.js";

interface Balance {
  /** The month's codes, and what is left of them. */
  allowance: number;
  monthly: number;
  extra: number;
  left: number;
}

/** Each merchant's balance, in one read for all of them. */
export async function balancesOf(client: DbClient, merchantIds: string[], now = new Date()) {
  const his = { merchantId: { in: merchantIds } };
  const [allowances, months, extras] = await Promise.all([
    monthlyCodes(client, merchantIds, now),
    client.$queryRaw<{ merchantId: string; moved: number }[]>`
      SELECT e.merchant_id AS "merchantId", sum(e.monthly_delta)::int AS moved
        FROM message_credit_entries e
        LEFT JOIN merchant_subscriptions s ON s.merchant_id = e.merchant_id AND s.status = 'active'
       WHERE e.merchant_id = ANY(${merchantIds}::uuid[]) AND e.created_at >= ${countedFromOf(now)}
       GROUP BY e.merchant_id`,
    client.messageCreditEntry.groupBy({
      by: ["merchantId"],
      where: { ...his, extraDelta: { not: 0 } },
      _sum: { extraDelta: true },
    }),
  ]);
  const moved = new Map(months.map((row) => [row.merchantId, row.moved]));
  const bought = new Map(extras.map((row) => [row.merchantId, row._sum.extraDelta ?? 0]));
  const balance = (id: string): Balance => {
    const allowance = allowances.get(id) ?? 0;
    // A smaller plan, or last month's message returned this month, may put the sum outside it.
    const monthly = Math.min(allowance, Math.max(0, allowance + (moved.get(id) ?? 0)));
    const extra = Math.max(0, bought.get(id) ?? 0);
    return { allowance, monthly, extra, left: monthly + extra };
  };
  return new Map(merchantIds.map((id) => [id, balance(id)]));
}

export async function balanceOf(client: DbClient, merchantId: string, now = new Date()) {
  return (await balancesOf(client, [merchantId], now)).get(merchantId) as Balance;
}

/**
 * Few enough to say so: a tenth of the month's codes and never fewer than ten; three, where the
 * month brings no more than ten (ق-558).
 */
export const isLow = ({ allowance, left }: Pick<Balance, "allowance" | "left">) =>
  left <= (allowance > 10 ? Math.max(10, allowance / 10) : 3);

/** What one merchant's credit gains and loses is written one line after another. */
export const creditInTurn = (tx: Prisma.TransactionClient, merchantId: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`message-credit:${merchantId}`}))`;

async function unitsOf(channel: PhoneChannel, client: DbClient = prisma) {
  return channel === "whatsapp" ? 1 : (await creditSettings(client)).smsUnits;
}

const merchantOf = async (storeId: string) =>
  (await prisma.store.findUniqueOrThrow({ where: { id: storeId }, select: { merchantId: true } }))
    .merchantId;

/**
 * Takes a message's codes before it is sent; null when they are not all there. The answer is the
 * line written, for `giveBack`.
 */
export async function takeCredit(message: {
  storeId: string;
  purpose: string;
  channel: PhoneChannel;
  codeId: string;
}): Promise<string | null> {
  const { storeId, purpose, channel, codeId } = message;
  const kind = purpose === "sign_in" ? "sign_in_code" : "order_code";
  const merchantId = await merchantOf(storeId);
  return prisma.$transaction(async (tx) => {
    await creditInTurn(tx, merchantId);
    const [units, balance] = [await unitsOf(channel, tx), await balanceOf(tx, merchantId)];
    if (balance.left < units) return null;
    const fromMonth = Math.min(units, balance.monthly);
    const entry = await tx.messageCreditEntry.create({
      data: {
        ...{ merchantId, storeId, channel, codeId, kind },
        ...{ monthlyDelta: -fromMonth, extraDelta: fromMonth - units },
      },
      select: { id: true },
    });
    return entry.id;
  });
}

/** The message was not handed over: its codes come back, once, to where they were. */
export async function giveBack(entryId: string) {
  const taken = await dbForPlatformDesk().messageCreditEntry.findUniqueOrThrow({
    where: { id: entryId },
  });
  const { merchantId, storeId, channel, codeId } = taken;
  await dbForPlatformDesk().messageCreditEntry.create({
    data: {
      ...{ merchantId, storeId, channel, codeId, kind: "returned", reversesId: taken.id },
      ...{ monthlyDelta: -taken.monthlyDelta, extraDelta: -taken.extraDelta },
    },
  });
}

/** Is there not one code left, by the cheapest way? */
export async function creditSpent(storeId: string) {
  return (await balanceOf(prisma, await merchantOf(storeId))).left < 1;
}
